import db from '../db_connection.js';

export const getAllUsers = async (req, res) => {
    try {
        const { role, search } = req.query;
        let query = 'SELECT user_id, first_name, last_name, email, phone, role, location, created_at FROM users WHERE 1=1';
        const params = [];

        if (role) { query += ' AND role = ?'; params.push(role); }
        if (search) {
            query += ' AND (first_name LIKE ? OR last_name LIKE ? OR email LIKE ?)';
            params.push(`%${search}%`, `%${search}%`, `%${search}%`);
        }
        query += ' ORDER BY created_at DESC';

        const [users] = await db.query(query, params);
        res.status(200).json({ success: true, data: users });
    } catch (error) {
        console.error('Get all users error:', error);
        res.status(500).json({ success: false, message: 'Failed to get users' });
    }
};

export const deleteUser = async (req, res) => {
    try {
        const { userId } = req.params;

        if (parseInt(userId) === req.user.user_id) {
            return res.status(400).json({ success: false, message: 'Cannot delete your own account' });
        }

        const [users] = await db.query('SELECT user_id, role FROM users WHERE user_id = ?', [userId]);
        if (users.length === 0) return res.status(404).json({ success: false, message: 'User not found' });
        if (users[0].role === 'admin') return res.status(400).json({ success: false, message: 'Cannot delete another admin' });

        await db.query('DELETE FROM users WHERE user_id = ?', [userId]);
        res.status(200).json({ success: true, message: 'User deleted successfully' });
    } catch (error) {
        console.error('Delete user error:', error);
        res.status(500).json({ success: false, message: 'Failed to delete user' });
    }
};

export const updateMarketPrice = async (req, res) => {
    try {
        const { crop_name, market_price } = req.body;

        if (!crop_name || !market_price) {
            return res.status(400).json({ success: false, message: 'crop_name and market_price are required' });
        }
        if (parseFloat(market_price) <= 0) {
            return res.status(400).json({ success: false, message: 'market_price must be a positive number' });
        }

        const [existing] = await db.query('SELECT id FROM market_prices WHERE crop_name = ?', [crop_name]);
        if (existing.length > 0) {
            await db.query('UPDATE market_prices SET market_price = ? WHERE crop_name = ?', [market_price, crop_name]);
        } else {
            await db.query('INSERT INTO market_prices (crop_name, market_price) VALUES (?,?)', [crop_name, market_price]);
        }

        res.status(200).json({ success: true, message: 'Market price updated successfully' });
    } catch (error) {
        console.error('Update market price error:', error);
        res.status(500).json({ success: false, message: 'Failed to update market price' });
    }
};

export const getAllTransactions = async (req, res) => {
    try {
        const { status } = req.query;
        let query = `
            SELECT t.transaction_id, t.quantity, t.amount, t.status, t.created_at,
                   t.payment_method, t.payment_status, t.delivery_agent_name, t.delivery_agent_phone,
                   c.crop_name,
                   f.first_name as farmer_first, f.last_name as farmer_last,
                   b.first_name as buyer_first, b.last_name as buyer_last
            FROM transactions t
            JOIN crops c ON t.crop_id = c.crop_id
            JOIN users f ON c.farmer_id = f.user_id
            JOIN users b ON t.buyer_id = b.user_id`;
        const params = [];

        if (status) { query += ' WHERE t.status = ?'; params.push(status); }
        query += ' ORDER BY t.created_at DESC';

        const [transactions] = await db.query(query, params);
        res.status(200).json({ success: true, data: transactions });
    } catch (error) {
        console.error('Get all transactions error:', error);
        res.status(500).json({ success: false, message: 'Failed to get transactions' });
    }
};

// Delivery Agents CRUD
export const getAllDeliveryAgents = async (req, res) => {
    try {
        const [agents] = await db.query(
            'SELECT * FROM delivery_agents ORDER BY created_at DESC'
        );
        res.status(200).json({ success: true, data: agents });
    } catch (error) {
        console.error('Get delivery agents error:', error);
        res.status(500).json({ success: false, message: 'Failed to get delivery agents' });
    }
};

export const addDeliveryAgent = async (req, res) => {
    try {
        const { name, phone, location } = req.body;

        if (!name || !phone) {
            return res.status(400).json({ success: false, message: 'Name and phone are required' });
        }

        const [result] = await db.query(
            'INSERT INTO delivery_agents (name, phone, location) VALUES (?,?,?)',
            [name, phone, location || null]
        );

        res.status(201).json({ 
            success: true, 
            message: 'Delivery agent added successfully',
            agentId: result.insertId 
        });
    } catch (error) {
        console.error('Add delivery agent error:', error);
        res.status(500).json({ success: false, message: 'Failed to add delivery agent' });
    }
};

export const deleteDeliveryAgent = async (req, res) => {
    try {
        const { agentId } = req.params;

        const [agents] = await db.query(
            'SELECT agent_id FROM delivery_agents WHERE agent_id = ?',
            [agentId]
        );

        if (agents.length === 0) {
            return res.status(404).json({ success: false, message: 'Delivery agent not found' });
        }

        await db.query('DELETE FROM delivery_agents WHERE agent_id = ?', [agentId]);

        res.status(200).json({ success: true, message: 'Delivery agent deleted successfully' });
    } catch (error) {
        console.error('Delete delivery agent error:', error);
        res.status(500).json({ success: false, message: 'Failed to delete delivery agent' });
    }
};
