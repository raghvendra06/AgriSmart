// Quick script to create test users - Run with: node scratch/create_test_users.js
import db from '../db_connection.js';
import bcrypt from 'bcryptjs';

async function createTestUsers() {
    try {
        // Check if users exist
        const [existing] = await db.query('SELECT user_id FROM users LIMIT 3');
        
        if (existing.length > 0) {
            console.log(`Success: found ${existing.length} users in database`);
            
            // Show existing users
            const [users] = await db.query('SELECT user_id, first_name, last_name, email, role FROM users');
            console.log('\nExisting users:');
            users.forEach(u => console.log(`  - ${u.email} (${u.role}): ${u.first_name} ${u.last_name}`));
            
            process.exit(0);
        }
        
        // Create test users (bypass OTP)
        const passwordHash = await bcrypt.hash('test1234', 12);
        
        // Test Farmer
        await db.query(
            'INSERT INTO users (first_name, last_name, email, phone, role, password_hash, location) VALUES (?,?,?,?,?,?,?)',
            ['John', 'Farmer', 'farmer@test.com', '9876543210', 'farmer', passwordHash, 'Pune, Maharashtra']
        );
        console.log('Success: created farmer@test.com (password: test1234)');
        
// Test Buyer
        await db.query(
            'INSERT INTO users (first_name, last_name, email, phone, role, password_hash, location) VALUES (?,?,?,?,?,?,?)',
            ['Jane', 'Buyer', 'buyer@test.com', '9876543211', 'buyer', passwordHash, 'Mumbai, Maharashtra']
        );
        console.log('Success: created buyer@test.com (password: test1234)');
        
        // Test Admin
        await db.query(
            'INSERT INTO users (first_name, last_name, email, phone, role, password_hash, location) VALUES (?,?,?,?,?,?,?)',
            ['Admin', 'User', 'admin@test.com', '9876543212', 'admin', passwordHash, 'Delhi, NCR']
        );
        console.log('Success: created admin@test.com (password: test1234)');
        
        console.log('\nSuccess: test users created. Login with:');
        console.log('   Email: farmer@test.com | Password: test1234');
        console.log('   Email: buyer@test.com | Password: test1234');
        console.log('   Email: admin@test.com | Password: test1234');
        
        process.exit(0);
    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    }
}

createTestUsers();
