// Quick migration script - Run with: node scratch/add_upi_column.js
import db from '../db_connection.js';

async function addUpiColumn() {
    try {
        // Check if column exists
        const [cols] = await db.query(
            `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
             WHERE TABLE_NAME = 'crops' AND COLUMN_NAME = 'upi_id' AND TABLE_SCHEMA = 'real_agrismart'`
        );
        
        if (cols.length === 0) {
            await db.query(`ALTER TABLE crops ADD COLUMN upi_id VARCHAR(255)`);
            console.log('Success: added upi_id column to crops table');
        } else {
            console.log('Success: upi_id column already exists');
        }
        
        process.exit(0);
    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    }
}

addUpiColumn();
