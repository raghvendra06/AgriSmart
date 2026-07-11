import db from '../db_connection.js';
import { getFallbackCropDetail, getFallbackMarketplace, isDevFallbackEnabled } from '../utils/devFallback.js';

const computeDeviation = (price, agmarkRef) => {
    if (!agmarkRef || agmarkRef <= 0) return null;
    const pct = (((price - agmarkRef) / agmarkRef) * 100).toFixed(0);
    return pct > 0 ? `+${pct}%` : `${pct}%`;
};

export const getMarketplace = async (req, res) => {
    try {
        const { search, location, min_price, max_price, sort = 'newest', page = 1, limit = 12 } = req.query;
        const offset = (parseInt(page) - 1) * parseInt(limit);

        const baseConditions = ['c.status = "active"'];
        const params = [];

        if (search) { baseConditions.push('c.crop_name LIKE ?'); params.push(`%${search}%`); }
        if (location) { baseConditions.push('u.location LIKE ?'); params.push(`%${location}%`); }
        if (min_price) { baseConditions.push('c.price >= ?'); params.push(parseFloat(min_price)); }
        if (max_price) { baseConditions.push('c.price <= ?'); params.push(parseFloat(max_price)); }

        const whereClause = 'WHERE ' + baseConditions.join(' AND ');

        const [[{ total }]] = await db.query(
            `SELECT COUNT(*) as total
             FROM crops c
             JOIN users u ON c.farmer_id = u.user_id
             ${whereClause}`,
            [...params]
        );

        let orderClause = 'ORDER BY c.created_at DESC';
        if (sort === 'price_asc') orderClause = 'ORDER BY c.price ASC';
        else if (sort === 'price_desc') orderClause = 'ORDER BY c.price DESC';

const [listings] = await db.query(
            `SELECT c.crop_id, c.crop_name, c.quantity, c.price, c.description, c.image_url, c.quality, c.created_at, c.upi_id,
                    u.first_name, u.last_name, u.location,
                    mp.market_price as agmark_ref
             FROM crops c
             JOIN users u ON c.farmer_id = u.user_id
             LEFT JOIN market_prices mp ON mp.crop_name = c.crop_name
             ${whereClause}
             ${orderClause}
             LIMIT ? OFFSET ?`,
            [...params, parseInt(limit), offset]
        );

        const formatted = listings.map(crop => ({
            ...crop,
            deviation: computeDeviation(crop.price, crop.agmark_ref),
        }));

        res.status(200).json({
            success: true,
            data: {
                listings: formatted,
                pagination: {
                    total,
                    page: parseInt(page),
                    limit: parseInt(limit),
                    pages: Math.ceil(total / parseInt(limit)),
                },
            },
        });
    } catch (error) {
        console.error('Marketplace error:', error);
        if (isDevFallbackEnabled()) {
            const { search, sort = 'newest', page = 1, limit = 12 } = req.query;
            const listings = getFallbackMarketplace({ search, sort });
            return res.status(200).json({
                success: true,
                data: {
                    listings,
                    pagination: {
                        total: listings.length,
                        page: parseInt(page),
                        limit: parseInt(limit),
                        pages: Math.max(1, Math.ceil(listings.length / parseInt(limit))),
                    },
                },
                fallback: true,
            });
        }
        res.status(500).json({ success: false, message: 'Failed to load marketplace' });
    }
};

export const getCropDetail = async (req, res) => {
    try {
        const { cropId } = req.params;

const [crops] = await db.query(
            `SELECT c.crop_id, c.crop_name, c.quantity, c.price, c.description, c.image_url, c.quality, c.created_at, c.upi_id,
                    u.user_id as farmer_id, u.first_name, u.last_name, u.location, u.phone,
                    mp.market_price as agmark_ref
             FROM crops c
             JOIN users u ON c.farmer_id = u.user_id
             LEFT JOIN market_prices mp ON mp.crop_name = c.crop_name
             WHERE c.crop_id = ? AND c.status = 'active'`,
            [cropId]
        );

        if (crops.length === 0) {
            return res.status(404).json({ success: false, message: 'Crop not found or unavailable' });
        }

        const crop = crops[0];
        crop.deviation = computeDeviation(crop.price, crop.agmark_ref);

        const [reviews] = await db.query(
            `SELECT r.review_id, r.rating, r.comment, r.created_at,
                    u.first_name, u.last_name
             FROM reviews r
             JOIN users u ON r.buyer_id = u.user_id
             WHERE r.crop_id = ?
             ORDER BY r.created_at DESC LIMIT 10`,
            [cropId]
        );

        const [[{ avgRating }]] = await db.query(
            'SELECT ROUND(AVG(rating), 1) as avgRating FROM reviews WHERE crop_id = ?',
            [cropId]
        );

        res.status(200).json({ success: true, data: { ...crop, reviews, avgRating: avgRating || null } });
    } catch (error) {
        console.error('Get crop detail error:', error);
        if (isDevFallbackEnabled()) {
            const crop = getFallbackCropDetail(req.params.cropId);
            if (!crop) return res.status(404).json({ success: false, message: 'Crop not found or unavailable' });
            return res.status(200).json({ success: true, data: crop, fallback: true });
        }
        res.status(500).json({ success: false, message: 'Failed to get crop details' });
    }
};

export const getMarketPrices = async (req, res) => {
    try {
        const [prices] = await db.query('SELECT * FROM market_prices ORDER BY crop_name ASC');
        res.status(200).json({ success: true, data: prices });
    } catch (error) {
        console.error('Get market prices error:', error);
        if (isDevFallbackEnabled()) {
            return res.status(200).json({
                success: true,
                data: [
                    { crop_name: 'Wheat', market_price: 2380 },
                    { crop_name: 'Rice', market_price: 2100 },
                    { crop_name: 'Maize', market_price: 1820 },
                ],
                fallback: true,
            });
        }
        res.status(500).json({ success: false, message: 'Failed to get market prices' });
    }
};

export const submitReview = async (req, res) => {
    try {
        const buyerId = req.user.user_id;
        const { cropId } = req.params;
        const { rating, comment, transaction_id } = req.body;

        if (!rating || parseInt(rating) < 1 || parseInt(rating) > 5) {
            return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
        }
        if (!transaction_id) {
            return res.status(400).json({ success: false, message: 'transaction_id is required' });
        }

        const [txns] = await db.query(
            'SELECT * FROM transactions WHERE transaction_id = ? AND buyer_id = ? AND crop_id = ? AND status = "Delivered"',
            [transaction_id, buyerId, cropId]
        );
        if (txns.length === 0) {
            return res.status(403).json({ success: false, message: 'You can only review after a delivered order' });
        }

        const [existing] = await db.query('SELECT review_id FROM reviews WHERE transaction_id = ?', [transaction_id]);
        if (existing.length > 0) {
            return res.status(409).json({ success: false, message: 'You have already reviewed this order' });
        }

        await db.query(
            'INSERT INTO reviews (crop_id, buyer_id, transaction_id, rating, comment) VALUES (?,?,?,?,?)',
            [cropId, buyerId, transaction_id, parseInt(rating), comment || null]
        );

        res.status(201).json({ success: true, message: 'Review submitted successfully' });
    } catch (error) {
        console.error('Submit review error:', error);
        res.status(500).json({ success: false, message: 'Failed to submit review' });
    }
};
