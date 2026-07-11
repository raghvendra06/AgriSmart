import db from '../db_connection.js';

export const getNotifications = async (req, res) => {
    try {
        const userId = req.user.user_id;
        const [notifications] = await db.query(
            'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
            [userId]
        );
        res.status(200).json({ success: true, data: notifications });
    } catch (error) {
        console.error('Get notifications error:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch notifications' });
    }
};

export const getUnreadCount = async (req, res) => {
    try {
        const userId = req.user.user_id;
        const [result] = await db.query(
            'SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = FALSE',
            [userId]
        );
        res.status(200).json({ success: true, data: { count: result[0].count } });
    } catch (error) {
        console.error('Get unread count error:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch unread count' });
    }
};

export const markAsRead = async (req, res) => {
    try {
        const userId = req.user.user_id;
        const { id } = req.params;
        await db.query(
            'UPDATE notifications SET is_read = TRUE WHERE id = ? AND user_id = ?',
            [id, userId]
        );
        res.status(200).json({ success: true, message: 'Notification marked as read' });
    } catch (error) {
        console.error('Mark notification error:', error);
        res.status(500).json({ success: false, message: 'Failed to mark notification' });
    }
};

// Core notification creation function - can be used by other controllers
export const createNotification = async (userId, message, type = 'info') => {
    try {
        await db.query(
            'INSERT INTO notifications (user_id, message, type) VALUES (?,?,?)',
            [userId, message, type]
        );
        console.log(`Notification created for user ${userId}: ${message}`);
    } catch (error) {
        console.error('Create notification error:', error);
    }
};

// Helper to create order-related notifications with user details
export const createOrderNotification = async (userId, message, type = 'order') => {
    await createNotification(userId, message, type);
};
