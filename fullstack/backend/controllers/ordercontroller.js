import db from '../db_connection.js';
import { createOrderNotification } from './notificationcontroller.js';
import {
    createFallbackOrder,
    getFallbackBuyerOrders,
    getFallbackFarmerOrders,
    isDevFallbackEnabled,
    updateFallbackOrderStatus,
} from '../utils/devFallback.js';

// Helper function to auto-assign delivery agent
const assignDeliveryAgent = async () => {
    try {
        // Get a random available delivery agent
        const [agents] = await db.query(
            'SELECT * FROM delivery_agents ORDER BY RAND() LIMIT 1'
        );
        if (agents.length === 0) {
            return null;
        }
        return agents[0];
    } catch (error) {
        console.error('Error assigning delivery agent:', error);
        return null;
    }
};

export const placeOrder = async (req, res) => {
    try {
        const buyerId = req.user.user_id;
        const { cropId, quantity } = req.body;

        if (!cropId || !quantity || parseFloat(quantity) <= 0) {
            return res.status(400).json({ success: false, message: 'Valid cropId and quantity are required' });
        }

        const [crops] = await db.query(
            'SELECT * FROM crops WHERE crop_id = ? AND status = "active"',
            [cropId]
        );
        if (crops.length === 0) {
            return res.status(404).json({ success: false, message: 'Crop not found or not available' });
        }

        const crop = crops[0];
        if (crop.farmer_id === buyerId) {
            return res.status(400).json({ success: false, message: 'You cannot order your own listing' });
        }
        if (parseFloat(quantity) > parseFloat(crop.quantity)) {
            return res.status(400).json({ success: false, message: `Only ${crop.quantity} kg available` });
        }

        const amount = (parseFloat(crop.price) * parseFloat(quantity)) / 100;

// Create order with "Placed" status - farmer will mark as "Ready for dispatch" later
        // Payment is considered complete when buyer places order via UPI
        const [result] = await db.query(
            'INSERT INTO transactions (crop_id, buyer_id, quantity, amount, status, payment_method, payment_status, upi_id) VALUES (?,?,?,?,?,?,?,?)',
            [cropId, buyerId, quantity, amount, 'Placed', 'UPI', 'Paid', crop.upi_id || null]
        );

        await db.query('UPDATE crops SET quantity = quantity - ? WHERE crop_id = ?', [quantity, cropId]);

const [updated] = await db.query('SELECT quantity FROM crops WHERE crop_id = ?', [cropId]);
        if (parseFloat(updated[0].quantity) <= 0) {
            await db.query('UPDATE crops SET status = "sold" WHERE crop_id = ?', [cropId]);
        }

        // Notify farmer about new order
        const [buyer] = await db.query('SELECT first_name, last_name FROM users WHERE user_id = ?', [buyerId]);
        const buyerName = buyer.length > 0 ? `${buyer[0].first_name} ${buyer[0].last_name}` : 'A buyer';
        await createOrderNotification(
            crop.farmer_id,
            `New order! ${buyerName} ordered ${quantity}kg of ${crop.crop_name} for ₹${Number(amount).toLocaleString()}`,
            'order'
        );

        res.status(201).json({
            success: true, 
            message: 'Order placed! Farmer will mark it ready for dispatch.',
            transactionId: result.insertId
        });
    } catch (error) {
        console.error('Place order error:', error);
        if (isDevFallbackEnabled()) {
            const result = createFallbackOrder(req.user, req.body);
            if (result.error) return res.status(400).json({ success: false, message: result.error });
            return res.status(201).json({ success: true, message: 'Order placed in development fallback', transactionId: result.order.transaction_id, fallback: true });
        }
        res.status(500).json({ success: false, message: 'Failed to place order' });
    }
};

export const getBuyerOrders = async (req, res) => {
    try {
        const buyerId = req.user.user_id;
        const { status } = req.query;

        let query = `
            SELECT t.transaction_id, t.quantity, t.amount, t.status, t.created_at, t.updated_at,
                   t.payment_method, t.payment_status, t.delivery_agent_name, t.delivery_agent_phone,
                   c.crop_id, c.crop_name, c.price, c.image_url,
                   u.first_name, u.last_name, u.location as farmer_location, u.phone as farmer_phone
            FROM transactions t
            JOIN crops c ON t.crop_id = c.crop_id
            JOIN users u ON c.farmer_id = u.user_id
            WHERE t.buyer_id = ?`;
        const params = [buyerId];

        if (status) { query += ' AND t.status = ?'; params.push(status); }
        query += ' ORDER BY t.created_at DESC';

        const [orders] = await db.query(query, params);
        res.status(200).json({ success: true, data: orders });
    } catch (error) {
        console.error('Get buyer orders error:', error);
        if (isDevFallbackEnabled()) {
            return res.status(200).json({ success: true, data: getFallbackBuyerOrders(req.user.user_id), fallback: true });
        }
        res.status(500).json({ success: false, message: 'Failed to get orders' });
    }
};

export const getFarmerOrders = async (req, res) => {
    try {
        const farmerId = req.user.user_id;
        const { status } = req.query;

        let query = `
            SELECT t.transaction_id, t.quantity, t.amount, t.status, t.created_at, t.updated_at,
                   t.payment_method, t.payment_status, t.delivery_agent_name, t.delivery_agent_phone,
                   c.crop_id, c.crop_name, c.price,
                   u.first_name, u.last_name, u.location as buyer_location, u.phone as buyer_phone
            FROM transactions t
            JOIN crops c ON t.crop_id = c.crop_id
            JOIN users u ON t.buyer_id = u.user_id
            WHERE c.farmer_id = ?`;
        const params = [farmerId];

        if (status) { query += ' AND t.status = ?'; params.push(status); }
        query += ' ORDER BY t.created_at DESC';

        const [orders] = await db.query(query, params);
        res.status(200).json({ success: true, data: orders });
    } catch (error) {
        console.error('Get farmer orders error:', error);
        if (isDevFallbackEnabled()) {
            return res.status(200).json({ success: true, data: getFallbackFarmerOrders(req.user.user_id), fallback: true });
        }
        res.status(500).json({ success: false, message: 'Failed to get orders' });
    }
};

export const getOrderById = async (req, res) => {
    try {
        const { transactionId } = req.params;
        const userId = req.user.user_id;
        const userRole = req.user.role;

        const [transactions] = await db.query(
            `SELECT t.transaction_id, t.quantity, t.amount, t.status, t.created_at, t.updated_at,
                    t.payment_method, t.payment_status, t.delivery_boy, t.upi_id,
                    c.crop_id, c.crop_name, c.price, c.image_url, c.farmer_id,
                    f.first_name as farmer_first, f.last_name as farmer_last,
                    f.location as farmer_location, f.phone as farmer_phone,
                    b.first_name as buyer_first, b.last_name as buyer_last,
                    b.location as buyer_location, b.phone as buyer_phone,
                    t.buyer_id
             FROM transactions t
             JOIN crops c ON t.crop_id = c.crop_id
             JOIN users f ON c.farmer_id = f.user_id
             JOIN users b ON t.buyer_id = b.user_id
             WHERE t.transaction_id = ?`,
            [transactionId]
        );

        if (transactions.length === 0) {
            return res.status(404).json({ success: false, message: 'Transaction not found' });
        }

        const txn = transactions[0];
        if (userRole !== 'admin' && txn.farmer_id !== userId && txn.buyer_id !== userId) {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }

        res.status(200).json({ success: true, data: txn });
    } catch (error) {
        console.error('Get order error:', error);
        res.status(500).json({ success: false, message: 'Failed to get order' });
    }
};

export const updateOrderStatus = async (req, res) => {
    try {
        const { transactionId } = req.params;
        const { status, deliveryBoy } = req.body;
        const userId = req.user.user_id;
        const userRole = req.user.role;

        const validStatuses = ['Confirmed', 'Dispatched', 'Delivered', 'Completed', 'Cancelled'];
        if (status && !validStatuses.includes(status)) {
            return res.status(400).json({ success: false, message: `Status must be one of: ${validStatuses.join(', ')}` });
        }

        const [transactions] = await db.query(
            'SELECT t.*, c.farmer_id FROM transactions t JOIN crops c ON t.crop_id = c.crop_id WHERE t.transaction_id = ?',
            [transactionId]
        );

        if (transactions.length === 0) {
            return res.status(404).json({ success: false, message: 'Transaction not found' });
        }

        const txn = transactions[0];

        if (userRole === 'buyer') {
            if (txn.buyer_id !== userId) return res.status(403).json({ success: false, message: 'Forbidden' });
            if (status && status !== 'Cancelled') return res.status(403).json({ success: false, message: 'Buyers can only cancel orders' });
        }

        if (userRole === 'farmer') {
            if (txn.farmer_id !== userId) return res.status(403).json({ success: false, message: 'Forbidden' });
            if (status === 'Cancelled' && ['Delivered', 'Completed', 'Cancelled'].includes(txn.status)) {
                return res.status(400).json({ success: false, message: 'Cannot cancel a delivered or already cancelled order' });
            }
        }

        if (['Delivered', 'Completed', 'Cancelled'].includes(txn.status) && status) {
            return res.status(400).json({ success: false, message: `Order is already ${txn.status}` });
        }

        const updates = [];
        const values = [];

        if (status) {
            updates.push('status = ?');
            values.push(status);
        }
        if (deliveryBoy !== undefined) {
            updates.push('delivery_agent_name = ?');
            values.push(deliveryBoy || null);
        }

        if (updates.length === 0) {
            return res.status(400).json({ success: false, message: 'No update provided' });
        }

        values.push(transactionId);
        await db.query(`UPDATE transactions SET ${updates.join(', ')} WHERE transaction_id = ?`, values);

if (status === 'Cancelled') {
            await db.query(
                'UPDATE crops SET quantity = quantity + ?, status = "active" WHERE crop_id = ?',
                [txn.quantity, txn.crop_id]
            );
            // Notify farmer/buyer about cancellation
            const [cropInfo] = await db.query('SELECT crop_name FROM crops WHERE crop_id = ?', [txn.crop_id]);
            const cropName = cropInfo.length > 0 ? cropInfo[0].crop_name : 'Your order';
            
            if (userRole === 'buyer') {
                await createOrderNotification(
                    txn.farmer_id,
                    `Order cancelled! ${cropName} order has been cancelled by the buyer.`,
                    'order'
                );
            } else if (userRole === 'farmer') {
                await createOrderNotification(
                    txn.buyer_id,
                    `Order cancelled! Your ${cropName} order has been cancelled by the farmer.`,
                    'order'
                );
            }
        }

        res.status(200).json({ success: true, message: 'Order updated successfully' });
    } catch (error) {
        console.error('Update order status error:', error);
        if (isDevFallbackEnabled()) {
            const order = updateFallbackOrderStatus(req.params.transactionId, req.body.status);
            if (!order) return res.status(404).json({ success: false, message: 'Transaction not found' });
            return res.status(200).json({ success: true, message: 'Order updated successfully', fallback: true });
        }
        res.status(500).json({ success: false, message: 'Failed to update order status' });
    }
};

// Buyer marks order as received
export const markOrderReceived = async (req, res) => {
    try {
        const { transactionId } = req.params;
        const userId = req.user.user_id;

        const [transactions] = await db.query(
            'SELECT t.*, c.farmer_id FROM transactions t JOIN crops c ON t.crop_id = c.crop_id WHERE t.transaction_id = ?',
            [transactionId]
        );

        if (transactions.length === 0) {
            return res.status(404).json({ success: false, message: 'Transaction not found' });
        }

        const txn = transactions[0];

        if (txn.buyer_id !== userId) {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }

        // Accept Confirmed or Dispatched status for buyer to mark as received
        if (!['Delivered', 'Dispatched', 'Confirmed'].includes(txn.status)) {
            return res.status(400).json({ success: false, message: 'Order must be Confirmed, Dispatched or Delivered to mark as received' });
        }

await db.query(
            'UPDATE transactions SET status = "Completed" WHERE transaction_id = ?',
            [transactionId]
        );

        // Notify farmer about order completion
        const [orderInfo] = await db.query(
            'SELECT t.*, c.crop_name FROM transactions t JOIN crops c ON t.crop_id = c.crop_id WHERE t.transaction_id = ?',
            [transactionId]
        );

        if (orderInfo.length > 0) {
            const order = orderInfo[0];
            await createOrderNotification(
                order.farmer_id,
                `Order completed! Your ${order.crop_name} has been delivered to the buyer.`,
                'order'
            );
        }

        res.status(200).json({ success: true, message: 'Order marked as received and completed!' });
    } catch (error) {
        console.error('Mark order received error:', error);
        if (isDevFallbackEnabled()) {
            const order = updateFallbackOrderStatus(req.params.transactionId, 'Completed');
            if (!order) return res.status(404).json({ success: false, message: 'Transaction not found' });
            return res.status(200).json({ success: true, message: 'Order marked as received and completed', fallback: true });
        }
        res.status(500).json({ success: false, message: 'Failed to mark order as received' });
    }
};

// Farmer marks order as ready for dispatch
export const markReadyForDispatch = async (req, res) => {
    try {
        const { transactionId } = req.params;
        const userId = req.user.user_id;
        const { deliveryBoy } = req.body;

        const [transactions] = await db.query(
            'SELECT t.*, c.farmer_id FROM transactions t JOIN crops c ON t.crop_id = c.crop_id WHERE t.transaction_id = ?',
            [transactionId]
        );

        if (transactions.length === 0) {
            return res.status(404).json({ success: false, message: 'Transaction not found' });
        }

        const txn = transactions[0];

        // Check if user is the farmer who owns the crop
        if (txn.farmer_id !== userId) {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }

        if (txn.status !== 'Placed' && txn.status !== 'Confirmed') {
            return res.status(400).json({ success: false, message: 'Order must be in Placed or Confirmed status to mark ready for dispatch' });
        }

        // Get a delivery agent
        const agent = deliveryBoy ? null : await assignDeliveryAgent();

        // Update status to Dispatched (or Confirmed if no delivery agent)
        const newStatus = agent ? 'Dispatched' : 'Confirmed';
        
await db.query(
            'UPDATE transactions SET status = ?, delivery_agent_name = ?, delivery_agent_phone = ? WHERE transaction_id = ?',
            [newStatus, agent ? agent.name : (deliveryBoy || null), agent ? agent.phone : (deliveryBoy ? '' : null), transactionId]
        );

        // Get crop and buyer info for notification
        const [orderInfo] = await db.query(
            'SELECT t.*, c.crop_name FROM transactions t JOIN crops c ON t.crop_id = c.crop_id WHERE t.transaction_id = ?',
            [transactionId]
        );
        
        if (orderInfo.length > 0) {
            const order = orderInfo[0];
            // Notify buyer about dispatch/confirmation
            if (newStatus === 'Dispatched') {
                await createOrderNotification(
                    order.buyer_id,
                    `Order dispatched! Your ${order.crop_name} order is on the way. Delivery agent: ${order.delivery_agent_name}`,
                    'order'
                );
            } else {
                await createOrderNotification(
                    order.buyer_id,
                    `Order confirmed! Farmer is preparing your ${order.crop_name} for dispatch.`,
                    'order'
                );
            }
        }

        res.status(200).json({
            success: true, 
            message: agent ? 'Order marked as dispatched with delivery agent!' : 'Order marked as confirmed!',
            deliveryAgent: agent
        });
    } catch (error) {
        console.error('Mark ready for dispatch error:', error);
        if (isDevFallbackEnabled()) {
            const order = updateFallbackOrderStatus(req.params.transactionId, 'Confirmed');
            if (!order) return res.status(404).json({ success: false, message: 'Transaction not found' });
            return res.status(200).json({ success: true, message: 'Order marked as confirmed', fallback: true });
        }
        res.status(500).json({ success: false, message: 'Failed to mark order ready for dispatch' });
    }
};
