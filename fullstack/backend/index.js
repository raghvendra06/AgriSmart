import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import './config/env.js';
import authRoutes from './routes/authroutes.js';
import dashboardRoutes from './routes/dashboardroutes.js';
import cropRoutes from './routes/croproutes.js';
import orderRoutes from './routes/orderroutes.js';
import soilRoutes from './routes/soilroutes.js';
import marketplaceRoutes from './routes/marketplaceroutes.js';
import adminRoutes from './routes/adminroutes.js';
import notificationRoutes from './routes/notificationroutes.js';
import chatRoutes from './routes/chatroutes.js';
import db from './db_connection.js';

const app = express();

app.use(cors({
    origin: ['http://localhost:5173', 'http://localhost:5174', 'http://127.0.0.1:5173', 'http://127.0.0.1:5174', 'http://localhost:3000'],
    credentials: true,
}));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/crops', cropRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/soil', soilRoutes);
app.use('/api/marketplace', marketplaceRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/chat', chatRoutes);

app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ success: false, message: 'Internal server error' });
});

const migrateTransactionColumns = async () => {
    try {
        const commands = [
            `ALTER TABLE transactions ADD COLUMN payment_method ENUM('UPI','COD') NOT NULL DEFAULT 'UPI'`,
            `ALTER TABLE transactions ADD COLUMN payment_status ENUM('Paid','Pending') NOT NULL DEFAULT 'Paid'`,
            `ALTER TABLE transactions ADD COLUMN upi_id VARCHAR(255)`,
            `ALTER TABLE transactions ADD COLUMN delivery_boy VARCHAR(255)`,
            `ALTER TABLE transactions ADD COLUMN delivery_agent_id INT`,
            `ALTER TABLE transactions ADD COLUMN delivery_agent_name VARCHAR(255)`,
            `ALTER TABLE transactions ADD COLUMN delivery_agent_phone VARCHAR(20)`,
            `ALTER TABLE transactions MODIFY COLUMN status ENUM('Placed','Confirmed','Dispatched','Delivered','Completed','Cancelled') NOT NULL DEFAULT 'Placed'`
        ];
        
        for (const cmd of commands) {
            try {
                await db.query(cmd);
            } catch (err) {
                // Column already exists, skip
                if (!err.message.includes('Duplicate column')) throw err;
            }
        }
        console.log('Transaction schema migration completed.');
    } catch (error) {
        console.warn('Transaction schema migration warning:', error.message);
    }
};

const migrateCropsUpiId = async () => {
    try {
        // Check if column exists first
        const [cols] = await db.query(`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'crops' AND COLUMN_NAME = 'upi_id'`);
        if (cols.length === 0) {
            await db.query(`ALTER TABLE crops ADD COLUMN upi_id VARCHAR(255)`);
            console.log('Crops upi_id column migration completed.');
        } else {
            console.log('Crops upi_id column already exists.');
        }
    } catch (error) {
        console.warn('Crops upi_id column migration warning:', error.message);
    }
};

const migrateDeliveryAgentsTable = async () => {
    try {
        await db.query(`
            CREATE TABLE IF NOT EXISTS delivery_agents (
                agent_id INT PRIMARY KEY AUTO_INCREMENT,
                name VARCHAR(100) NOT NULL,
                phone VARCHAR(20) NOT NULL,
                location VARCHAR(255),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_name (name)
            )
        `);
        console.log('Delivery agents table migration completed.');
    } catch (error) {
        console.warn('Delivery agents table migration warning:', error.message);
    }
};

const PORT = 5555; // Forced to 5555 to completely avoid AirPlay Receiver conflicts on port 5000

migrateDeliveryAgentsTable().then(() => {
    migrateCropsUpiId().then(() => {
        migrateTransactionColumns().finally(() => {
            app.listen(PORT, () => {
                console.log(`Server running on http://localhost:${PORT}`);
            });
        });
    });
});
