import express from 'express';
import { getNotifications, getUnreadCount, markAsRead } from '../controllers/notificationcontroller.js';
import { protect } from '../middleware/authmiddleware.js';

const router = express.Router();

router.get('/', protect, getNotifications);
router.get('/unread-count', protect, getUnreadCount);
router.put('/:id', protect, markAsRead);

export default router;
