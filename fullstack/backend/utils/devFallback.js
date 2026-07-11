const fallbackUsers = [
    { user_id: 1, first_name: 'Ravi', last_name: 'Kumar', email: 'ravi1@gmail.com', phone: '9876543210', role: 'farmer', location: 'Haryana', password: 'hash1' },
    { user_id: 2, first_name: 'Amit', last_name: 'Sharma', email: 'amit1@gmail.com', phone: '9876543211', role: 'buyer', location: 'Delhi', password: 'hash2' },
    { user_id: 3, first_name: 'Suresh', last_name: 'Yadav', email: 'suresh1@gmail.com', phone: '9876543212', role: 'farmer', location: 'UP', password: 'hash3' },
    { user_id: 4, first_name: 'Neha', last_name: 'Verma', email: 'neha1@gmail.com', phone: '9876543213', role: 'buyer', location: 'Punjab', password: 'hash4' },
    { user_id: 5, first_name: 'Admin', last_name: 'User', email: 'admin@gmail.com', phone: '9876543214', role: 'admin', location: 'India', password: 'admin1234' },
];

let nextCropId = 100;
let nextScanId = 100;
let nextOrderId = 100;

const fallbackListings = [
    { crop_id: 1, farmer_id: 1, crop_name: 'Wheat', quantity: 50, price: 2400, description: 'Good quality wheat', image_url: 'img1.jpg', quality: 5, upi_id: 'ravi@upi', status: 'active', created_at: new Date().toISOString(), first_name: 'Ravi', last_name: 'Kumar', location: 'Haryana', agmark_ref: 2380 },
    { crop_id: 2, farmer_id: 3, crop_name: 'Rice', quantity: 30, price: 2100, description: 'Premium rice', image_url: 'img2.jpg', quality: 4, upi_id: 'suresh@upi', status: 'pending', created_at: new Date().toISOString(), first_name: 'Suresh', last_name: 'Yadav', location: 'UP', agmark_ref: 2100 },
    { crop_id: 3, farmer_id: 1, crop_name: 'Maize', quantity: 20, price: 1800, description: 'Fresh maize', image_url: 'img3.jpg', quality: 5, upi_id: 'ravi@upi', status: 'active', created_at: new Date().toISOString(), first_name: 'Ravi', last_name: 'Kumar', location: 'Haryana', agmark_ref: 1820 },
];

const fallbackScans = [];
const fallbackOrders = [];

export const isDevFallbackEnabled = () => process.env.NODE_ENV !== 'production';

export const publicUser = (user) => user && ({
    id: user.user_id,
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    location: user.location,
});

export const findFallbackUserByEmail = (email) => (
    fallbackUsers.find(user => user.email.toLowerCase() === String(email || '').toLowerCase())
);

export const findFallbackUserById = (id) => (
    fallbackUsers.find(user => user.user_id === Number(id))
);

export const findFallbackUserByRole = (role) => (
    fallbackUsers.find(user => user.role === role)
);

export const getFallbackMarketplace = ({ search = '', sort = 'newest' } = {}) => {
    const q = String(search).toLowerCase();
    let listings = fallbackListings.filter(item => item.status === 'active');

    if (q) {
        listings = listings.filter(item =>
            item.crop_name.toLowerCase().includes(q) ||
            item.location.toLowerCase().includes(q) ||
            item.first_name.toLowerCase().includes(q)
        );
    }

    listings = [...listings].sort((a, b) => {
        if (sort === 'price_asc') return Number(a.price) - Number(b.price);
        if (sort === 'price_desc') return Number(b.price) - Number(a.price);
        return new Date(b.created_at) - new Date(a.created_at);
    });

    return listings.map(item => ({ ...item, deviation: computeDeviation(item.price, item.agmark_ref) }));
};

export const getFallbackCropDetail = (cropId) => {
    const crop = fallbackListings.find(item => item.crop_id === Number(cropId) && item.status === 'active');
    return crop ? { ...crop, deviation: computeDeviation(crop.price, crop.agmark_ref), reviews: [], avgRating: null } : null;
};

export const getFallbackListingsForFarmer = (farmerId) => {
    const listings = fallbackListings
        .filter(item => item.farmer_id === Number(farmerId))
        .map(item => ({ ...item, deviation: computeDeviation(item.price, item.agmark_ref) }));

    return {
        listings,
        stats: {
            active: listings.filter(item => item.status === 'active').length,
            pending: listings.filter(item => item.status === 'pending').length,
            sold: listings.filter(item => item.status === 'sold').length,
            totalRevenue: 0,
        },
    };
};

export const createFallbackListing = (farmer, payload) => {
    const listing = {
        crop_id: nextCropId++,
        farmer_id: farmer.user_id,
        crop_name: payload.crop_name,
        quantity: Number(payload.quantity),
        price: Number(payload.price),
        description: payload.description || null,
        image_url: payload.image_url || null,
        quality: payload.quality || 5,
        upi_id: payload.upi_id,
        status: 'pending',
        created_at: new Date().toISOString(),
        first_name: farmer.first_name,
        last_name: farmer.last_name,
        location: farmer.location,
        agmark_ref: null,
    };
    fallbackListings.unshift(listing);
    return listing;
};

export const getFallbackAdminListings = () => fallbackListings.map(item => ({
    ...item,
    deviation: computeDeviation(item.price, item.agmark_ref),
}));

export const updateFallbackListingStatus = (cropId, status, reason = null) => {
    const listing = fallbackListings.find(item => item.crop_id === Number(cropId));
    if (!listing) return null;
    listing.status = status;
    listing.rejection_reason = reason;
    return listing;
};

export const addFallbackSoilScan = (farmerId, scan) => {
    const row = {
        analysis_id: nextScanId++,
        farmer_id: Number(farmerId),
        soil_type: scan.soil_type,
        confidence: scan.confidence || null,
        recommendations: scan.recommendations || [],
        image_url: scan.image_url || null,
        created_at: new Date().toISOString(),
    };
    fallbackScans.unshift(row);
    return row;
};

export const getFallbackSoilScans = (farmerId) => (
    fallbackScans.filter(scan => scan.farmer_id === Number(farmerId))
);

export const createFallbackOrder = (buyer, { cropId, quantity }) => {
    const crop = fallbackListings.find(item => item.crop_id === Number(cropId) && item.status === 'active');
    if (!crop) return { error: 'Crop not found or not available' };
    if (crop.farmer_id === buyer.user_id) return { error: 'You cannot order your own listing' };

    const qty = Number(quantity);
    if (!qty || qty <= 0) return { error: 'Valid quantity is required' };
    if (qty > Number(crop.quantity)) return { error: `Only ${crop.quantity} kg available` };

    const order = {
        transaction_id: nextOrderId++,
        crop_id: crop.crop_id,
        buyer_id: buyer.user_id,
        farmer_id: crop.farmer_id,
        quantity: qty,
        amount: (Number(crop.price) * qty) / 100,
        status: 'Placed',
        payment_method: 'UPI',
        payment_status: 'Paid',
        upi_id: crop.upi_id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        crop_name: crop.crop_name,
        price: crop.price,
        image_url: crop.image_url,
        first_name: buyer.first_name,
        last_name: buyer.last_name,
        buyer_phone: buyer.phone,
        farmer_first_name: crop.first_name,
        farmer_last_name: crop.last_name,
        farmer_location: crop.location,
    };

    crop.quantity = Number(crop.quantity) - qty;
    if (crop.quantity <= 0) crop.status = 'sold';
    fallbackOrders.unshift(order);

    return { order };
};

export const getFallbackBuyerOrders = (buyerId) => (
    fallbackOrders
        .filter(order => order.buyer_id === Number(buyerId))
        .map(order => ({
            ...order,
            first_name: order.farmer_first_name,
            last_name: order.farmer_last_name,
            farmer_location: order.farmer_location,
        }))
);

export const getFallbackFarmerOrders = (farmerId) => (
    fallbackOrders
        .filter(order => order.farmer_id === Number(farmerId))
        .map(order => ({
            ...order,
            first_name: findFallbackUserById(order.buyer_id)?.first_name,
            last_name: findFallbackUserById(order.buyer_id)?.last_name,
            buyer_phone: findFallbackUserById(order.buyer_id)?.phone,
        }))
);

export const updateFallbackOrderStatus = (transactionId, status) => {
    const order = fallbackOrders.find(item => item.transaction_id === Number(transactionId));
    if (!order) return null;
    order.status = status;
    order.updated_at = new Date().toISOString();
    return order;
};

const computeDeviation = (price, agmarkRef) => {
    if (!agmarkRef || agmarkRef <= 0) return null;
    const pct = (((Number(price) - Number(agmarkRef)) / Number(agmarkRef)) * 100).toFixed(0);
    return pct > 0 ? `+${pct}%` : `${pct}%`;
};
