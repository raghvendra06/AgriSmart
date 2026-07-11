CREATE DATABASE IF NOT EXISTS real_agrismart;
USE real_agrismart;

CREATE TABLE users (
    user_id INT PRIMARY KEY AUTO_INCREMENT,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    phone VARCHAR(20),
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('farmer', 'buyer', 'admin') NOT NULL DEFAULT 'farmer',
    location VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_email (email),
    INDEX idx_role (role)
);

CREATE TABLE otps (
    otp_id INT PRIMARY KEY AUTO_INCREMENT,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(20),
    role ENUM('farmer', 'buyer', 'admin'),
    password_hash VARCHAR(255),
    location VARCHAR(255),
    otp VARCHAR(6) NOT NULL,
    action VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_email_action (email, action)
);

CREATE TABLE market_prices (
    id INT PRIMARY KEY AUTO_INCREMENT,
    crop_name VARCHAR(100) NOT NULL UNIQUE,
    market_price DECIMAL(10,2) NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE crops (
    crop_id INT PRIMARY KEY AUTO_INCREMENT,
    farmer_id INT NOT NULL,
    crop_name VARCHAR(100) NOT NULL,
    quantity DECIMAL(10,2) NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    description TEXT,
    image_url VARCHAR(500),
    quality INT DEFAULT 5,
    upi_id VARCHAR(100),
    status ENUM('pending','active','sold','rejected') NOT NULL DEFAULT 'pending',
    rejection_reason TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (farmer_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_status (status),
    INDEX idx_farmer_id (farmer_id)
);

CREATE TABLE delivery_agents (
    agent_id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    location VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_name (name)
);

CREATE TABLE transactions (
    transaction_id INT PRIMARY KEY AUTO_INCREMENT,
    crop_id INT NOT NULL,
    buyer_id INT NOT NULL,
    quantity DECIMAL(10,2) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    status ENUM('Placed','Confirmed','Dispatched','Delivered','Completed','Cancelled') NOT NULL DEFAULT 'Placed',
    payment_method ENUM('UPI','COD') NOT NULL DEFAULT 'UPI',
    payment_status ENUM('Paid','Pending') NOT NULL DEFAULT 'Paid',
    upi_id VARCHAR(255),
    delivery_agent_id INT,
    delivery_agent_name VARCHAR(255),
    delivery_agent_phone VARCHAR(20),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (crop_id) REFERENCES crops(crop_id) ON DELETE CASCADE,
    FOREIGN KEY (buyer_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (delivery_agent_id) REFERENCES delivery_agents(agent_id) ON DELETE SET NULL,
    INDEX idx_buyer_id (buyer_id),
    INDEX idx_status (status)
);

CREATE TABLE soil_analysis (
    analysis_id INT PRIMARY KEY AUTO_INCREMENT,
    farmer_id INT NOT NULL,
    soil_type VARCHAR(100) NOT NULL,
    confidence DECIMAL(5,2),
    recommendations JSON,
    image_url VARCHAR(500),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (farmer_id) REFERENCES users(user_id) ON DELETE CASCADE,
    INDEX idx_farmer_id (farmer_id)
);

CREATE TABLE reviews (
    review_id INT PRIMARY KEY AUTO_INCREMENT,
    crop_id INT NOT NULL,
    buyer_id INT NOT NULL,
    transaction_id INT NOT NULL UNIQUE,
    rating TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (crop_id) REFERENCES crops(crop_id) ON DELETE CASCADE,
    FOREIGN KEY (buyer_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (transaction_id) REFERENCES transactions(transaction_id) ON DELETE CASCADE
);

INSERT INTO market_prices (crop_name, market_price) VALUES
('Wheat', 2380.00), ('Rice', 2100.00), ('Maize', 1820.00),
('Soybean', 3920.00), ('Cotton', 6500.00), ('Sugarcane', 315.00),
('Mustard', 5200.00), ('Groundnut', 5500.00), ('Turmeric', 7800.00),
('Onion', 1200.00);
INSERT INTO users (first_name, last_name, email, phone, password_hash, role, location) VALUES
('Ravi','Kumar','ravi1@gmail.com','9876543210','hash1','farmer','Haryana'),
('Amit','Sharma','amit1@gmail.com','9876543211','hash2','buyer','Delhi'),
('Suresh','Yadav','suresh1@gmail.com','9876543212','hash3','farmer','UP'),
('Neha','Verma','neha1@gmail.com','9876543213','hash4','buyer','Punjab'),
('Admin','User','admin@gmail.com','9876543214','hash5','admin','India');

INSERT INTO otps (first_name, last_name, email, phone, role, password_hash, location, otp, action) VALUES
('Ravi','Kumar','ravi2@gmail.com','9876500001','farmer','hash6','Haryana','123456','userverification'),
('Amit','Sharma','amit2@gmail.com','9876500002','buyer','hash7','Delhi','234567','userverification'),
('Suresh','Yadav','suresh2@gmail.com','9876500003','farmer','hash8','UP','345678','passwordreset'),
('Neha','Verma','neha2@gmail.com','9876500004','buyer','hash9','Punjab','456789','userverification'),
('Raj','Singh','raj@gmail.com','9876500005','farmer','hash10','Rajasthan','567890','passwordreset');

INSERT INTO crops (farmer_id, crop_name, quantity, price, description, image_url, status) VALUES
(1,'Wheat',50,2400,'Good quality wheat','img1.jpg','active'),
(3,'Rice',30,2100,'Premium rice','img2.jpg','pending'),
(1,'Maize',20,1800,'Fresh maize','img3.jpg','active'),
(3,'Cotton',15,6400,'Organic cotton','img4.jpg','sold'),
(1,'Mustard',25,5100,'High oil mustard','img5.jpg','active');

INSERT INTO transactions (crop_id, buyer_id, quantity, amount, status) VALUES
(1,2,10,24000,'Placed'),
(2,4,5,10500,'Confirmed'),
(3,2,8,14400,'Delivered'),
(4,4,3,19200,'Dispatched'),
(5,2,6,30600,'Cancelled');

INSERT INTO soil_analysis (farmer_id, soil_type, confidence, recommendations, image_url) VALUES
(1,'Loamy',92.5,'["Wheat","Maize"]','soil1.jpg'),
(3,'Sandy',85.0,'["Groundnut","Cotton"]','soil2.jpg'),
(1,'Clay',88.0,'["Rice"]','soil3.jpg'),
(3,'Black',90.0,'["Cotton","Soybean"]','soil4.jpg'),
(1,'Red',80.0,'["Millets"]','soil5.jpg');

INSERT INTO reviews (crop_id, buyer_id, transaction_id, rating, comment) VALUES
(1,2,1,5,'Excellent quality'),
(2,4,2,4,'Good rice'),
(3,2,3,5,'Very fresh'),
(4,4,4,3,'Average cotton'),
(5,2,5,2,'Not satisfied');