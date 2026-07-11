import db from '../db_connection.js';
import { sendOtpMail } from '../utils/email.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
    findFallbackUserByEmail,
    findFallbackUserByRole,
    isDevFallbackEnabled,
    publicUser,
} from '../utils/devFallback.js';

const generateToken = (id, role) =>
    jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '7d' });

const setCookieToken = (res, token) => {
    res.cookie('token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
    });
};

const sendAuthResponse = (res, user, message = 'Login successful') => {
    const token = generateToken(user.user_id, user.role);
    setCookieToken(res, token);

    res.status(200).json({
        success: true,
        message,
        user: publicUser(user),
    });
};

const tryFallbackLogin = (req, res) => {
    if (!isDevFallbackEnabled()) return false;

    const { email, password } = req.body;
    const user = findFallbackUserByEmail(email);
    if (!user || password !== user.password) {
        res.status(401).json({
            success: false,
            message: 'Invalid email or password. Demo users: ravi1@gmail.com/hash1, amit1@gmail.com/hash2, admin@gmail.com/hash5',
        });
        return true;
    }

    sendAuthResponse(res, user, 'Development fallback login successful');
    return true;
};

// In-memory storage for development fallback mode registration
const pendingRegistrations = new Map();

// Helper to check database availability
const checkDbConnection = async () => {
    try {
        const connection = await db.getConnection();
        connection.release();
        return true;
    } catch {
        return false;
    }
};

export const register = async (req, res) => {
    try {
        const { first_name, last_name, email, phone, password, role, location } = req.body;

        if (!first_name || !last_name || !email || !phone || !password || !role || !location) {
            return res.status(400).json({ success: false, message: 'All fields are required' });
        }
        if (password.length < 8) {
            return res.status(400).json({ success: false, message: 'Password must be at least 8 characters' });
        }
        if (!['farmer', 'buyer'].includes(role)) {
            return res.status(400).json({ success: false, message: 'Role must be farmer or buyer' });
        }

        // Check fallback users first
        const fallbackUser = findFallbackUserByEmail(email);
        if (fallbackUser) {
            return res.status(409).json({ success: false, message: 'Email is already registered' });
        }

        // Check database if available
        const isDbAvailable = await checkDbConnection();
        
        if (isDbAvailable) {
            const [existing] = await db.query('SELECT user_id FROM users WHERE email = ?', [email]);
            if (existing.length > 0) {
                return res.status(409).json({ success: false, message: 'Email is already registered' });
            }

            const otp = Math.floor(100000 + Math.random() * 900000).toString();
            const passwordHash = await bcrypt.hash(password, 12);

            await db.query('DELETE FROM otps WHERE email = ? AND action = ?', [email, 'userverification']);

            const [result] = await db.query(
                'INSERT INTO otps (first_name, last_name, email, phone, role, password_hash, location, otp, action) VALUES (?,?,?,?,?,?,?,?,?)',
                [first_name, last_name, email, phone, role, passwordHash, location, otp, 'userverification']
            );

            const info = await sendOtpMail(email, otp, 'userverification');
            if (!info || info.accepted.length === 0) {
                return res.status(500).json({ success: false, message: 'Failed to send OTP email. Please try again.' });
            }

            res.status(201).json({ success: true, message: 'OTP sent to your email', otpId: String(result.insertId) });
        } else {
            // Development fallback mode without database
            const pendingKey = `pending_${Date.now()}`;
            const otp = Math.floor(100000 + Math.random() * 900000).toString();
            
            pendingRegistrations.set(pendingKey, {
                first_name, last_name, email, phone, role, password, location, otp
            });

            console.log(`[DEV] Registration pending for ${email}. OTP: ${otp}`);
            console.log(`[DEV] To verify: POST /api/auth/verify-otp with body { otpId: "${pendingKey}", otp: "${otp}" }`);
            
            res.status(201).json({ 
                success: true, 
                message: 'Development mode: Registration initiated. Check server console for OTP.',
                otpId: pendingKey,
                devMode: true
            });
        }
    } catch (error) {
        console.error('Register error:', error);
        res.status(500).json({ success: false, message: 'Registration failed' });
    }
};

export const verifyOtp = async (req, res) => {
    try {
        const otpId = req.body.otpId !== undefined && req.body.otpId !== null ? String(req.body.otpId).trim() : '';
        const otp = req.body.otp !== undefined && req.body.otp !== null ? String(req.body.otp).trim() : '';

        if (!otpId || !otp) {
            return res.status(400).json({ success: false, message: 'OTP ID and OTP are required' });
        }
        if (!/^\d{6}$/.test(otp)) {
            return res.status(400).json({ success: false, message: 'Enter a valid 6-digit OTP' });
        }

        // Check if this is a development fallback mode registration
        if (otpId.startsWith('pending_')) {
            const pending = pendingRegistrations.get(otpId);
            if (!pending) {
                return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });
            }
            if (pending.otp !== otp) {
                return res.status(400).json({ success: false, message: 'Invalid OTP' });
            }
            
            // Remove from pending
            pendingRegistrations.delete(otpId);
            console.log(`[DEV] Account verified: ${pending.email}, Role: ${pending.role}`);
            
            res.status(201).json({ success: true, message: 'Account verified successfully. You can now log in.' });
            return;
        }

        // Database mode
        const isDbAvailable = await checkDbConnection();
        if (!isDbAvailable) {
            return res.status(400).json({ success: false, message: 'Database not available' });
        }

        const [otps] = await db.query(
            'SELECT * FROM otps WHERE otp_id = ? AND otp = ? AND action = ? AND created_at > DATE_SUB(NOW(), INTERVAL 10 MINUTE)',
            [otpId, otp, 'userverification']
        );

        if (otps.length === 0) {
            return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });
        }

        const record = otps[0];

        const [existing] = await db.query('SELECT user_id FROM users WHERE email = ?', [record.email]);
        if (existing.length > 0) {
            await db.query('DELETE FROM otps WHERE otp_id = ?', [otpId]);
            return res.status(409).json({ success: false, message: 'Account already verified. Please log in.' });
        }

        await db.query(
            'INSERT INTO users (first_name, last_name, email, phone, role, password_hash, location) VALUES (?,?,?,?,?,?,?)',
            [record.first_name, record.last_name, record.email, record.phone, record.role, record.password_hash, record.location]
        );

        await db.query('DELETE FROM otps WHERE email = ? AND action = ?', [record.email, 'userverification']);

        res.status(201).json({ success: true, message: 'Account verified successfully. You can now log in.' });
    } catch (error) {
        console.error('Verify OTP error:', error);
        res.status(500).json({ success: false, message: 'OTP verification failed' });
    }
};

export const login = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ success: false, message: 'Email and password are required' });
        }

        // Check fallback users first
        const fallbackUser = findFallbackUserByEmail(email);
        if (fallbackUser) {
            if (password === fallbackUser.password) {
                sendAuthResponse(res, fallbackUser, 'Development fallback login successful');
                return;
            } else {
                return res.status(401).json({ success: false, message: 'Invalid email or password' });
            }
        }

        // Try database login
        const isDbAvailable = await checkDbConnection();
        
        if (!isDbAvailable) {
            if (!tryFallbackLogin(req, res)) {
                return res.status(401).json({ 
                    success: false, 
                    message: 'Invalid email or password. Demo: ravi1@gmail.com/hash1' 
                });
            }
            return;
        }

        const [users] = await db.query(
            'SELECT user_id, first_name, last_name, email, phone, role, password_hash, location FROM users WHERE email = ?',
            [email]
        );

        if (users.length === 0) {
            return res.status(401).json({ success: false, message: 'Invalid email or password' });
        }

        const user = users[0];
        let isMatch = await bcrypt.compare(password, user.password_hash);

        if (!isMatch && process.env.NODE_ENV !== 'production' && user.password_hash === password) {
            isMatch = true;
            const upgradedHash = await bcrypt.hash(password, 12);
            await db.query('UPDATE users SET password_hash = ? WHERE user_id = ?', [upgradedHash, user.user_id]);
        }

        if (!isMatch) {
            return res.status(401).json({ success: false, message: 'Invalid email or password' });
        }

        sendAuthResponse(res, user);
    } catch (error) {
        console.error('Login error:', error);
        if (!tryFallbackLogin(req, res)) {
            res.status(500).json({ success: false, message: 'Login failed' });
        }
    }
};

export const demoLogin = async (req, res) => {
    try {
        if (process.env.NODE_ENV === 'production') {
            return res.status(403).json({ success: false, message: 'Demo login is disabled in production' });
        }

        const { role = 'farmer' } = req.body;
        if (!['farmer', 'buyer', 'admin'].includes(role)) {
            return res.status(400).json({ success: false, message: 'Role must be farmer, buyer, or admin' });
        }

        // Check fallback users first
        const fallbackUser = findFallbackUserByRole(role);
        if (fallbackUser) {
            sendAuthResponse(res, fallbackUser, 'Development fallback demo login successful');
            return;
        }

        // Try database
        const isDbAvailable = await checkDbConnection();
        if (!isDbAvailable) {
            return res.status(500).json({ success: false, message: 'Demo login failed. No database.' });
        }

        let [users] = await db.query(
            'SELECT user_id, first_name, last_name, email, phone, role, location FROM users WHERE role = ? ORDER BY user_id ASC LIMIT 1',
            [role]
        );

        if (users.length === 0) {
            const demoPasswordHash = await bcrypt.hash('demo12345', 12);
            const demoUser = {
                farmer: ['Demo', 'Farmer', 'farmer.demo@agrismart.local', '9000000001', 'Punjab'],
                buyer: ['Demo', 'Buyer', 'buyer.demo@agrismart.local', '9000000002', 'Delhi'],
                admin: ['Demo', 'Admin', 'admin.demo@agrismart.local', '9000000003', 'India'],
            }[role];

            await db.query(
                'INSERT INTO users (first_name, last_name, email, phone, role, password_hash, location) VALUES (?,?,?,?,?,?,?)',
                [...demoUser.slice(0, 4), role, demoPasswordHash, demoUser[4]]
            );

            [users] = await db.query(
                'SELECT user_id, first_name, last_name, email, phone, role, location FROM users WHERE role = ? ORDER BY user_id DESC LIMIT 1',
                [role]
            );
        }

        sendAuthResponse(res, users[0], 'Demo login successful');
    } catch (error) {
        console.error('Demo login error:', error);
        const user = findFallbackUserByRole(req.body.role || 'farmer');
        if (user) {
            sendAuthResponse(res, user, 'Development fallback demo login successful');
            return;
        }
        res.status(500).json({ success: false, message: 'Demo login failed' });
    }
};

export const logout = (req, res) => {
    res.clearCookie('token', { 
        httpOnly: true, 
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax' 
    });
    res.status(200).json({ success: true, message: 'Logged out successfully' });
};

export const getMe = (req, res) => {
    const u = req.user;
    res.status(200).json({
        success: true,
        user: {
            id: u.user_id,
            first_name: u.first_name,
            last_name: u.last_name,
            email: u.email,
            phone: u.phone,
            role: u.role,
            location: u.location,
        },
    });
};

export const forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) return res.status(400).json({ success: false, message: 'Email is required' });

        const isDbAvailable = await checkDbConnection();
        if (isDbAvailable) {
            const [users] = await db.query('SELECT user_id FROM users WHERE email = ?', [email]);
            if (users.length > 0) {
                const otp = Math.floor(100000 + Math.random() * 900000).toString();
                await db.query('DELETE FROM otps WHERE email = ? AND action = ?', [email, 'passwordreset']);
                await db.query(
                    'INSERT INTO otps (email, otp, action) VALUES (?,?,?)',
                    [email, otp, 'passwordreset']
                );
                await sendOtpMail(email, otp, 'passwordreset');
            }
        }

        res.status(200).json({ success: true, message: 'If that email is registered, an OTP has been sent.' });
    } catch (error) {
        console.error('Forgot password error:', error);
        res.status(500).json({ success: false, message: 'Failed to process request' });
    }
};

export const resetPassword = async (req, res) => {
    try {
        const { email, otp, newPassword } = req.body;

        if (!email || !otp || !newPassword || newPassword.length < 8) {
            return res.status(400).json({ success: false, message: 'Email, OTP, and new password (min 8 chars) are required' });
        }

        const isDbAvailable = await checkDbConnection();
        if (!isDbAvailable) {
            return res.status(400).json({ success: false, message: 'Database not available' });
        }

        const [otps] = await db.query(
            'SELECT * FROM otps WHERE email = ? AND otp = ? AND action = ? AND created_at > DATE_SUB(NOW(), INTERVAL 10 MINUTE)',
            [email, otp, 'passwordreset']
        );

        if (otps.length === 0) {
            return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });
        }

        const passwordHash = await bcrypt.hash(newPassword, 12);
        await db.query('UPDATE users SET password_hash = ? WHERE email = ?', [passwordHash, email]);
        await db.query('DELETE FROM otps WHERE email = ? AND action = ?', [email, 'passwordreset']);

        res.status(200).json({ success: true, message: 'Password reset successfully. You can now log in.' });
    } catch (error) {
        console.error('Reset password error:', error);
        res.status(500).json({ success: false, message: 'Password reset failed' });
    }
};

export const updateProfile = async (req, res) => {
    try {
        const { first_name, last_name, phone, location } = req.body;
        const userId = req.user.user_id;

        if (!first_name || !last_name || !phone || !location) {
            return res.status(400).json({ success: false, message: 'First name, last_name, phone, and location are required' });
        }

        const isDbAvailable = await checkDbConnection();
        if (isDbAvailable) {
            await db.query(
                'UPDATE users SET first_name = ?, last_name = ?, phone = ?, location = ? WHERE user_id = ?',
                [first_name, last_name, phone, location, userId]
            );
        }

        res.status(200).json({ success: true, message: 'Profile updated successfully' });
    } catch (error) {
        console.error('Update profile error:', error);
        res.status(500).json({ success: false, message: 'Failed to update profile' });
    }
};
