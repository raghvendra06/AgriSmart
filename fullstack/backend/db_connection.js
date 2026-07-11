import mysql from 'mysql2/promise';
import './config/env.js';

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
});

let databaseAvailable = false;

pool.getConnection()
    .then(connection => {
        console.log('Connected to MySQL database');
        databaseAvailable = true;
        connection.release();
    })
    .catch(error => {
        databaseAvailable = false;
        console.error('Database connection failed:', error.message);
        if (process.env.NODE_ENV !== 'production') {
            console.warn('Continuing in development fallback mode. Fix fullstack/backend/.env for persistent MySQL data.');
        }
    });

export const isDatabaseAvailable = () => databaseAvailable;
export default pool;
