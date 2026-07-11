import db from '../db_connection.js';
import {
    createFallbackListing,
    getFallbackAdminListings,
    getFallbackListingsForFarmer,
    isDevFallbackEnabled,
    updateFallbackListingStatus,
} from '../utils/devFallback.js';

const computeDeviation = (price, agmarkRef) => {
    if (!agmarkRef || agmarkRef <= 0) return 'N/A';
    const pct = (((price - agmarkRef) / agmarkRef) * 100).toFixed(0);
    return pct > 0 ? `+${pct}%` : `${pct}%`;
};

export const createListing = async (req, res) => {
    try {
        const farmerId = req.user.user_id;
        const { crop_name, quantity, price, description, image_url, quality, upi_id } = req.body;

        if (!crop_name || !quantity || !price) {
            return res.status(400).json({ success: false, message: 'crop_name, quantity, and price are required' });
        }
        if (parseFloat(quantity) <= 0 || parseFloat(price) <= 0) {
            return res.status(400).json({ success: false, message: 'quantity and price must be positive numbers' });
        }
        if (!upi_id || upi_id.trim().length === 0) {
            return res.status(400).json({ success: false, message: 'UPI ID is required to receive payments' });
        }

        const [result] = await db.query(
            'INSERT INTO crops (farmer_id, crop_name, quantity, price, description, image_url, quality, upi_id, status) VALUES (?,?,?,?,?,?,?,?,?)',
            [farmerId, crop_name, quantity, price, description || null, image_url || null, quality || 'Grade A', upi_id, 'pending']
        );

        res.status(201).json({ success: true, message: 'Listing submitted for admin review', cropId: result.insertId });
    } catch (error) {
        console.error('Create listing error:', error);
        if (isDevFallbackEnabled()) {
            const listing = createFallbackListing(req.user, req.body);
            return res.status(201).json({ success: true, message: 'Listing submitted for admin review in development fallback', cropId: listing.crop_id, fallback: true });
        }
        res.status(500).json({ success: false, message: 'Failed to create listing' });
    }
};

export const getMyListings = async (req, res) => {
    try {
        const farmerId = req.user.user_id;
        const { status } = req.query;

let query = `
            SELECT c.crop_id, c.crop_name, c.quantity, c.price, c.description,
                   c.image_url, c.status, c.rejection_reason, c.created_at,
                   c.upi_id, mp.market_price as agmark_ref
            FROM crops c
            LEFT JOIN market_prices mp ON mp.crop_name = c.crop_name
            WHERE c.farmer_id = ?`;
        const params = [farmerId];

        if (status) { query += ' AND c.status = ?'; params.push(status); }
        query += ' ORDER BY c.created_at DESC';

        const [listings] = await db.query(query, params);

        const formatted = listings.map(crop => ({
            ...crop,
            deviation: computeDeviation(crop.price, crop.agmark_ref),
        }));

        const [
            [[{ active }]],
            [[{ pending }]],
            [[{ sold }]],
            [[{ totalRevenue }]],
        ] = await Promise.all([
            db.query('SELECT COUNT(*) as active FROM crops WHERE farmer_id = ? AND status = "active"', [farmerId]),
            db.query('SELECT COUNT(*) as pending FROM crops WHERE farmer_id = ? AND status = "pending"', [farmerId]),
            db.query('SELECT COUNT(*) as sold FROM crops WHERE farmer_id = ? AND status = "sold"', [farmerId]),
db.query(
                'SELECT COALESCE(SUM(t.amount), 0) as totalRevenue FROM transactions t JOIN crops c ON t.crop_id = c.crop_id WHERE c.farmer_id = ? AND t.status = "Completed"',
                [farmerId]
            ),
        ]);

        res.status(200).json({
            success: true,
            data: { listings: formatted, stats: { active, pending, sold, totalRevenue } },
        });
    } catch (error) {
        console.error('Get listings error:', error);
        if (isDevFallbackEnabled()) {
            return res.status(200).json({ success: true, data: getFallbackListingsForFarmer(req.user.user_id), fallback: true });
        }
        res.status(500).json({ success: false, message: 'Failed to get listings' });
    }
};

export const updateListing = async (req, res) => {
    try {
        const farmerId = req.user.user_id;
        const { cropId } = req.params;
        const { crop_name, quantity, price, description } = req.body;

        const [crops] = await db.query(
            'SELECT * FROM crops WHERE crop_id = ? AND farmer_id = ?',
            [cropId, farmerId]
        );
        if (crops.length === 0) return res.status(404).json({ success: false, message: 'Listing not found' });
        if (crops[0].status === 'sold') return res.status(400).json({ success: false, message: 'Cannot edit a sold listing' });

        const existing = crops[0];
        await db.query(
            'UPDATE crops SET crop_name = ?, quantity = ?, price = ?, description = ?, status = "pending", rejection_reason = NULL WHERE crop_id = ? AND farmer_id = ?',
            [
                crop_name || existing.crop_name,
                quantity || existing.quantity,
                price || existing.price,
                description !== undefined ? description : existing.description,
                cropId,
                farmerId,
            ]
        );

        res.status(200).json({ success: true, message: 'Listing updated and resubmitted for review' });
    } catch (error) {
        console.error('Update listing error:', error);
        res.status(500).json({ success: false, message: 'Failed to update listing' });
    }
};

export const deleteListing = async (req, res) => {
    try {
        const farmerId = req.user.user_id;
        const { cropId } = req.params;

        const [crops] = await db.query(
            'SELECT * FROM crops WHERE crop_id = ? AND farmer_id = ?',
            [cropId, farmerId]
        );
        if (crops.length === 0) return res.status(404).json({ success: false, message: 'Listing not found' });
        if (crops[0].status === 'sold') return res.status(400).json({ success: false, message: 'Cannot delete a sold listing' });

        await db.query('DELETE FROM crops WHERE crop_id = ? AND farmer_id = ?', [cropId, farmerId]);
        res.status(200).json({ success: true, message: 'Listing deleted successfully' });
    } catch (error) {
        console.error('Delete listing error:', error);
        res.status(500).json({ success: false, message: 'Failed to delete listing' });
    }
};

export const approveListing = async (req, res) => {
    try {
        const { cropId } = req.params;

        const [crops] = await db.query('SELECT * FROM crops WHERE crop_id = ?', [cropId]);
        if (crops.length === 0) return res.status(404).json({ success: false, message: 'Listing not found' });
        if (crops[0].status !== 'pending') return res.status(400).json({ success: false, message: 'Only pending listings can be approved' });

        await db.query('UPDATE crops SET status = "active", rejection_reason = NULL WHERE crop_id = ?', [cropId]);
        res.status(200).json({ success: true, message: 'Listing approved and now live on marketplace' });
    } catch (error) {
        console.error('Approve listing error:', error);
        if (isDevFallbackEnabled()) {
            const listing = updateFallbackListingStatus(req.params.cropId, 'active');
            if (!listing) return res.status(404).json({ success: false, message: 'Listing not found' });
            return res.status(200).json({ success: true, message: 'Listing approved and now live on marketplace', fallback: true });
        }
        res.status(500).json({ success: false, message: 'Failed to approve listing' });
    }
};

export const rejectListing = async (req, res) => {
    try {
        const { cropId } = req.params;
        const { reason } = req.body;

        const [crops] = await db.query('SELECT * FROM crops WHERE crop_id = ?', [cropId]);
        if (crops.length === 0) return res.status(404).json({ success: false, message: 'Listing not found' });

        await db.query(
            'UPDATE crops SET status = "rejected", rejection_reason = ? WHERE crop_id = ?',
            [reason || null, cropId]
        );
        res.status(200).json({ success: true, message: 'Listing rejected' });
    } catch (error) {
        console.error('Reject listing error:', error);
        if (isDevFallbackEnabled()) {
            const listing = updateFallbackListingStatus(req.params.cropId, 'rejected', req.body?.reason || null);
            if (!listing) return res.status(404).json({ success: false, message: 'Listing not found' });
            return res.status(200).json({ success: true, message: 'Listing rejected', fallback: true });
        }
        res.status(500).json({ success: false, message: 'Failed to reject listing' });
    }
};

export const getAllListingsAdmin = async (req, res) => {
    try {
        const { status } = req.query;
        let query = `
            SELECT c.crop_id, c.crop_name, c.quantity, c.price, c.status,
                   c.rejection_reason, c.created_at,
                   u.first_name, u.last_name, u.location,
                   mp.market_price as agmark_ref
            FROM crops c
            JOIN users u ON c.farmer_id = u.user_id
            LEFT JOIN market_prices mp ON mp.crop_name = c.crop_name`;
        const params = [];

        if (status) { query += ' WHERE c.status = ?'; params.push(status); }
        query += ' ORDER BY c.created_at DESC';

        const [listings] = await db.query(query, params);
        const formatted = listings.map(crop => ({
            ...crop,
            deviation: computeDeviation(crop.price, crop.agmark_ref),
        }));

        res.status(200).json({ success: true, data: formatted });
    } catch (error) {
        console.error('Admin get listings error:', error);
        if (isDevFallbackEnabled()) {
            return res.status(200).json({ success: true, data: getFallbackAdminListings(), fallback: true });
        }
        res.status(500).json({ success: false, message: 'Failed to get listings' });
    }
};
