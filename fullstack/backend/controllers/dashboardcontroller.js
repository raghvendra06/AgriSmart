import db from '../db_connection.js';
import { getFallbackAdminListings, getFallbackListingsForFarmer, getFallbackMarketplace, isDevFallbackEnabled } from '../utils/devFallback.js';

const computeDeviation = (price, agmarkRef) => {
    if (!agmarkRef || agmarkRef <= 0) return 'N/A';
    const pct = (((price - agmarkRef) / agmarkRef) * 100).toFixed(0);
    return pct > 0 ? `+${pct}%` : `${pct}%`;
};

export const getFarmerDashboard = async (req, res) => {
    try {
        const farmerId = req.user.user_id;

        const [
            [[{ totalScans }]],
            [[{ activeListings }]],
            [[{ pendingOrders }]],
            [[{ totalRevenue }]],
        ] = await Promise.all([
            db.query('SELECT COUNT(*) as totalScans FROM soil_analysis WHERE farmer_id = ?', [farmerId]),
            db.query('SELECT COUNT(*) as activeListings FROM crops WHERE farmer_id = ? AND status = "active"', [farmerId]),
            db.query(
                'SELECT COUNT(*) as pendingOrders FROM transactions t JOIN crops c ON t.crop_id = c.crop_id WHERE c.farmer_id = ? AND t.status = "Placed"',
                [farmerId]
            ),
db.query(
                'SELECT COALESCE(SUM(t.amount), 0) as totalRevenue FROM transactions t JOIN crops c ON t.crop_id = c.crop_id WHERE c.farmer_id = ? AND t.payment_status = "Paid"',
                [farmerId]
            ),
        ]);

        const [latestScanRows] = await db.query(
            'SELECT analysis_id, soil_type, confidence, recommendations, created_at FROM soil_analysis WHERE farmer_id = ? ORDER BY created_at DESC LIMIT 1',
            [farmerId]
        );
        let latestScan = latestScanRows[0] || null;
        if (latestScan?.recommendations && typeof latestScan.recommendations === 'string') {
            try { latestScan.recommendations = JSON.parse(latestScan.recommendations); } catch { latestScan.recommendations = []; }
        }

        const [recentOrders] = await db.query(
            `SELECT t.transaction_id, c.crop_name, t.quantity, t.amount,
             u.first_name, u.last_name, t.status, t.created_at
             FROM transactions t
             JOIN crops c ON t.crop_id = c.crop_id
             JOIN users u ON t.buyer_id = u.user_id
             WHERE c.farmer_id = ?
             ORDER BY t.created_at DESC LIMIT 5`,
            [farmerId]
        );

        const [listingRows] = await db.query(
            `SELECT c.crop_id, c.crop_name, c.quantity, c.price, c.status, c.created_at,
             mp.market_price as agmark_ref
             FROM crops c
             LEFT JOIN market_prices mp ON mp.crop_name = c.crop_name
             WHERE c.farmer_id = ?
             ORDER BY c.created_at DESC LIMIT 5`,
            [farmerId]
        );

        const listings = listingRows.map(crop => ({
            ...crop,
            deviation: computeDeviation(crop.price, crop.agmark_ref),
        }));

        res.status(200).json({
            success: true,
            data: {
                stats: { totalScans, activeListings, pendingOrders, totalRevenue },
                latestScan,
                recentOrders,
                listings,
            },
        });
    } catch (error) {
        console.error('Farmer dashboard error:', error);
        if (isDevFallbackEnabled()) {
            const { listings, stats } = getFallbackListingsForFarmer(req.user.user_id);
            return res.status(200).json({
                success: true,
                data: {
                    stats: { totalScans: 0, activeListings: stats.active, pendingOrders: 0, totalRevenue: stats.totalRevenue },
                    latestScan: null,
                    recentOrders: [],
                    listings: listings.slice(0, 5),
                },
                fallback: true,
            });
        }
        res.status(500).json({ success: false, message: 'Failed to load farmer dashboard' });
    }
};

export const getBuyerDashboard = async (req, res) => {
    try {
        const buyerId = req.user.user_id;

        const [
            [[{ totalOrders }]],
            [[{ activeOrders }]],
            [[{ totalSpent }]],
            [[{ deliveredOrders }]],
        ] = await Promise.all([
            db.query('SELECT COUNT(*) as totalOrders FROM transactions WHERE buyer_id = ?', [buyerId]),
            db.query(
                'SELECT COUNT(*) as activeOrders FROM transactions WHERE buyer_id = ? AND status IN ("Placed","Confirmed","Dispatched")',
                [buyerId]
            ),
db.query(
                'SELECT COALESCE(SUM(amount), 0) as totalSpent FROM transactions WHERE buyer_id = ? AND payment_status = "Paid"',
                [buyerId]
            ),
            db.query(
                'SELECT COUNT(*) as deliveredOrders FROM transactions WHERE buyer_id = ? AND payment_status = "Paid"',
                [buyerId]
            ),
        ]);

        const [recentOrders] = await db.query(
            `SELECT t.transaction_id, c.crop_name, t.quantity, t.amount, c.image_url,
             u.first_name, u.last_name, u.location as farmer_location, t.status, t.created_at
             FROM transactions t
             JOIN crops c ON t.crop_id = c.crop_id
             JOIN users u ON c.farmer_id = u.user_id
             WHERE t.buyer_id = ?
             ORDER BY t.created_at DESC LIMIT 5`,
            [buyerId]
        );

        const [recommended] = await db.query(
            `SELECT c.crop_id, c.crop_name, c.quantity, c.price, c.image_url,
             u.first_name, u.last_name, u.location,
             mp.market_price as agmark_ref
             FROM crops c
             JOIN users u ON c.farmer_id = u.user_id
             LEFT JOIN market_prices mp ON mp.crop_name = c.crop_name
             WHERE c.status = 'active'
             ORDER BY c.created_at DESC LIMIT 6`
        );

        res.status(200).json({
            success: true,
            data: {
                stats: { totalOrders, activeOrders, totalSpent, deliveredOrders },
                recentOrders,
                recommended,
            },
        });
    } catch (error) {
        console.error('Buyer dashboard error:', error);
        if (isDevFallbackEnabled()) {
            return res.status(200).json({
                success: true,
                data: {
                    stats: { totalOrders: 0, activeOrders: 0, totalSpent: 0, deliveredOrders: 0 },
                    recentOrders: [],
                    recommended: getFallbackMarketplace().slice(0, 6),
                },
                fallback: true,
            });
        }
        res.status(500).json({ success: false, message: 'Failed to load buyer dashboard' });
    }
};

export const getAdminDashboard = async (req, res) => {
    try {
        const [
            [[{ totalUsers }]],
            [[{ totalFarmers }]],
            [[{ totalBuyers }]],
            [[{ pendingListings }]],
            [[{ activeListings }]],
            [[{ totalTransactions }]],
            [[{ totalRevenue }]],
            [[{ totalScans }]],
        ] = await Promise.all([
            db.query('SELECT COUNT(*) as totalUsers FROM users'),
            db.query('SELECT COUNT(*) as totalFarmers FROM users WHERE role = "farmer"'),
            db.query('SELECT COUNT(*) as totalBuyers FROM users WHERE role = "buyer"'),
            db.query('SELECT COUNT(*) as pendingListings FROM crops WHERE status = "pending"'),
            db.query('SELECT COUNT(*) as activeListings FROM crops WHERE status = "active"'),
            db.query('SELECT COUNT(*) as totalTransactions FROM transactions'),
db.query('SELECT COALESCE(SUM(amount), 0) as totalRevenue FROM transactions WHERE payment_status = "Paid"'),
            db.query('SELECT COUNT(*) as totalScans FROM soil_analysis'),
        ]);

        const [recentUsers] = await db.query(
            'SELECT user_id, first_name, last_name, email, phone, role, location, created_at FROM users ORDER BY created_at DESC LIMIT 5'
        );

        const [pendingRows] = await db.query(
            `SELECT c.crop_id, c.crop_name, c.quantity, c.price, c.created_at,
             u.first_name, u.last_name, u.location,
             mp.market_price as agmark_ref
             FROM crops c
             JOIN users u ON c.farmer_id = u.user_id
             LEFT JOIN market_prices mp ON mp.crop_name = c.crop_name
             WHERE c.status = 'pending'
             ORDER BY c.created_at ASC`
        );

        const pendingListingsList = pendingRows.map(crop => ({
            ...crop,
            deviation: computeDeviation(crop.price, crop.agmark_ref),
        }));

        res.status(200).json({
            success: true,
            data: {
                stats: { totalUsers, totalFarmers, totalBuyers, pendingListings, activeListings, totalTransactions, totalRevenue, totalScans },
                recentUsers,
                pendingListings: pendingListingsList,
            },
        });
    } catch (error) {
        console.error('Admin dashboard error:', error);
        if (isDevFallbackEnabled()) {
            const listings = getFallbackAdminListings();
            return res.status(200).json({
                success: true,
                data: {
                    stats: {
                        totalUsers: 5,
                        totalFarmers: 2,
                        totalBuyers: 2,
                        pendingListings: listings.filter(item => item.status === 'pending').length,
                        activeListings: listings.filter(item => item.status === 'active').length,
                        totalTransactions: 0,
                        totalRevenue: 0,
                        totalScans: 0,
                    },
                    recentUsers: [],
                    pendingListings: listings.filter(item => item.status === 'pending'),
                },
                fallback: true,
            });
        }
        res.status(500).json({ success: false, message: 'Failed to load admin dashboard' });
    }
};
