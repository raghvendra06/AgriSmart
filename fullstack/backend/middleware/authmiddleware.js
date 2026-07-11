import jwt from 'jsonwebtoken';
import db from '../db_connection.js';
import { findFallbackUserById, isDevFallbackEnabled } from '../utils/devFallback.js';

export const protect = async (req, res, next) => {
    try {
        const token = req.cookies?.token;
        if (!token) {
            return res.status(401).json({ success: false, message: 'Unauthorized: No token provided' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        try {
            const [users] = await db.query(
                'SELECT user_id, first_name, last_name, email, phone, role, location FROM users WHERE user_id = ?',
                [decoded.id]
            );

            if (users.length > 0) {
                req.user = users[0];
                return next();
            }
        } catch (error) {
            if (!isDevFallbackEnabled()) throw error;
            console.warn('Auth middleware using development fallback user:', error.message);
        }

        const fallbackUser = isDevFallbackEnabled() ? findFallbackUserById(decoded.id) : null;
        if (!fallbackUser) {
            return res.status(401).json({ success: false, message: 'Unauthorized: User not found' });
        }

        req.user = fallbackUser;
        next();
    } catch (error) {
        console.error('Auth middleware error:', error.message);
        return res.status(401).json({ success: false, message: 'Unauthorized: Invalid or expired token' });
    }
};

export const isFarmer = (req, res, next) => {
    if (req.user?.role === 'farmer') return next();
    return res.status(403).json({ success: false, message: 'Forbidden: Farmer access only' });
};

export const isBuyer = (req, res, next) => {
    if (req.user?.role === 'buyer') return next();
    return res.status(403).json({ success: false, message: 'Forbidden: Buyer access only' });
};

export const isAdmin = (req, res, next) => {
    if (req.user?.role === 'admin') return next();
    return res.status(403).json({ success: false, message: 'Forbidden: Admin access only' });
};
