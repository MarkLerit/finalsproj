const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const http = require('http');
const { Server } = require("socket.io");
const fs = require('fs');
const path = require('path');

// 1. Define User Schema and Model
const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true },
  role: {
    type: String,
    enum: ['customer', 'store-owner', 'admin', 'courier'],
    default: 'customer',
    required: true,
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'denied', 'deactivated'],
    default: 'approved',
    required: true,
  },
  address: { type: String },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: { type: [Number], default: [0, 0] } // [longitude, latitude]
  },
  profileImageUrl: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now },
});

const User = mongoose.model('User', userSchema);

// 1a. Define Product Schema and Model
const productSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String, required: true },
  price: { type: Number, required: true },
  stock: { type: Number, required: true, default: 0 },
  imageUrl: { type: String, required: false },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  category: { type: String, default: 'Uncategorized', required: true },
  status: {
    type: String,
    enum: ['active', 'flagged', 'suspended'],
    default: 'active',
    required: true,
  },
  reviews: [
    {
      user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      name: { type: String, required: true }, // User's name for display
      rating: { type: Number, required: true, min: 1, max: 5 },
      comment: { type: String, required: true },
      createdAt: { type: Date, default: Date.now }
    }
  ],
  averageRating: { type: Number, default: 0 },
  reviewCount: { type: Number, default: 0 },
  isReviewed: {
    type: Boolean, default: false
  },
});
const Product = mongoose.model('Product', productSchema);

// 1b. Define Order Schema and Model
const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  courier: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false },
  items: [
    {
      product: { type: Object, required: true },
      quantity: { type: Number, required: true },
      isReviewed: { type: Boolean, default: false },
    },
  ],
  shippingDetails: {
    name: { type: String, required: true },
    contactNumber: { type: String, required: true },
    address: { type: String, required: true },
    location: {
      type: {
        type: String,
        enum: ['Point'],
      },
      coordinates: { type: [Number] } // [longitude, latitude]
    }
  },
  totalAmount: { type: Number, required: true },
  status: {
    type: String,
    enum: ['Pending', 'Processing', 'Ready for Pickup', 'Out for Delivery', 'Delivered', 'Completed', 'Cancelled'],
    default: 'Pending'
  },
  createdAt: { type: Date, default: Date.now },
});

const Order = mongoose.model('Order', orderSchema);

// 1c. Define Conversation and Message Schemas
const messageSchema = new mongoose.Schema({
  conversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  receiver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});
const Message = mongoose.model('Message', messageSchema);

const conversationSchema = new mongoose.Schema({
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  lastMessage: {
    text: String,
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdAt: { type: Date }
  }
}, { timestamps: true });
const Conversation = mongoose.model('Conversation', conversationSchema);

// 1d. Define Notification Schema
const notificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  message: { type: String, required: true },
  isRead: { type: Boolean, default: false },
  link: { type: String }, // Optional link for navigation
  createdAt: { type: Date, default: Date.now },
});
const Notification = mongoose.model('Notification', notificationSchema);


const app = express();
const server = http.createServer(app);
const PORT = 5000;
const MONGO_URI = 'mongodb://localhost:27017/shopee-clone';

// 2. Connect to MongoDB
mongoose
  .connect(MONGO_URI)
  .then(() => console.log('MongoDB connected successfully.'))
  .catch((err) => console.error('MongoDB connection error:', err));

// FIX: Ensure the 'uploads' directory exists before starting the server.
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
  console.log(`Created directory: ${uploadsDir}`);
}

// Multer setup for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/'); // Make sure 'uploads' folder exists
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname);
  },
});
const upload = multer({ storage: storage });

// Serve static files from the 'uploads' directory
app.use('/uploads', express.static('uploads'));

const io = new Server(server, {
  cors: {
    origin: "http://localhost:4200", // Your Angular app URL
    methods: ["GET", "POST"]
  }
});


// Middleware
app.use(cors()); // Allows requests from your Angular app
app.use(express.json()); // Parses incoming JSON request bodies

app.get('/', (req, res) => {
  res.send('Backend server is running!');
});

// 3. Registration Endpoint
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    // Basic validation
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'All fields are required.' });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User with this email already exists.' });
    }

    // Hash the password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create and save the new user
    const newUser = new User({ name, email, password: hashedPassword, role: role || 'customer', status: 'approved' });
    await newUser.save();

    // Send single definitive success response
    const userPayload = { id: newUser._id, name: newUser.name, email: newUser.email, role: newUser.role, status: newUser.status, profileImageUrl: newUser.profileImageUrl };
    return res.status(201).json({ message: 'User registered successfully!', user: userPayload });

  } catch (error) {
    console.error('Registration error:', error);
    return res.status(500).json({ message: 'Server error during registration.' });
  }
});

// Courier Registration Endpoint
app.post('/api/register/courier', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'All fields are required.' });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User with this email already exists.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newCourier = new User({
      name,
      email,
      password: hashedPassword,
      role: 'courier',
      status: 'approved' // Couriers are approved by default for simplicity
    });
    await newCourier.save();

    const userPayload = { id: newCourier._id, name: newCourier.name, email: newCourier.email, role: newCourier.role, status: newCourier.status };
    res.status(201).json({ message: 'Courier registered successfully!', user: userPayload });
  } catch (error) {
    console.error('Courier registration error:', error);
    res.status(500).json({ message: 'Server error during courier registration.' });
  }
});

// 4. Product Endpoints

// GET all products for a specific owner
app.get('/api/products', async (req, res) => {
  const { ownerId } = req.query;
  try {
    if (ownerId) {
      const products = await Product.find({ owner: ownerId }).populate('owner', 'name');
      return res.status(200).json(products);
    }
    const allProducts = await Product.find({}).populate('owner', 'name');
    res.status(200).json(allProducts);
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ message: 'Server error fetching products.' });
  }
});

// POST a new product
app.post('/api/products', async (req, res) => {
  try {
    const { name, description, price, stock, imageUrl, owner, category } = req.body;
    if (!name || !description || !price || !owner) {
      return res.status(400).json({ message: 'Name, description, price, and owner are required.' });
    }

    const newProduct = new Product({ name, description, price, stock, imageUrl, owner, category });
    await newProduct.save();
    res.status(201).json({ message: 'Product created successfully!', product: newProduct });
  } catch (error) {
    console.error('Error creating product:', error);
    res.status(500).json({ message: 'Server error creating product.' });
  }
});

// POST an image upload
app.post('/api/upload', upload.single('image'), (req, res) => {
  res.status(201).json({ filePath: `/uploads/${req.file.filename}` });
});

// PUT (update) a product by ID
app.put('/api/products/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updatedProduct = await Product.findByIdAndUpdate(id, req.body, { new: true });
    if (!updatedProduct) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    res.status(200).json({ message: 'Product updated successfully!', product: updatedProduct });
  } catch (error) {
    console.error('Error updating product:', error);
    res.status(500).json({ message: 'Server error updating product.' });
  }
});

// DELETE a product by ID
app.delete('/api/products/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const deletedProduct = await Product.findByIdAndDelete(id);
    if (!deletedProduct) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    res.status(200).json({ message: 'Product deleted successfully!' });
  } catch (error) {
    console.error('Error deleting product:', error);
    res.status(500).json({ message: 'Server error deleting product.' });
  }
});

// 5. Admin Endpoints

// GET all users (for admin)
app.get('/api/admin/users', async (req, res) => {
  try {
    // In a real app, this would be protected by an admin-only auth middleware
    const users = await User.find({}).select('-password'); // Exclude passwords from the result
    res.status(200).json(users);
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ message: 'Server error fetching users.' });
  }
});

// PUT (update) a user's status (for admin)
app.put('/api/admin/users/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status || !['pending', 'approved', 'denied', 'deactivated'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status provided.' });
    }

    const updatedUser = await User.findByIdAndUpdate(id, { status }, { returnDocument: 'after' }).select('-password');
    if (!updatedUser) {
      return res.status(404).json({ message: 'User not found.' });
    }

    res.status(200).json({ message: 'User status updated successfully!', user: updatedUser });
  } catch (error) {
    console.error('Error updating user status:', error);
    res.status(500).json({ message: 'Server error updating user status.' });
  }
});

// PUT (update) a product's status (for admin)
app.put('/api/admin/products/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status || !['active', 'flagged', 'suspended'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status provided.' });
    }

    const updatedProduct = await Product.findByIdAndUpdate(id, { status }, { returnDocument: 'after' });
    if (!updatedProduct) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    res.status(200).json({ message: 'Product status updated successfully!', product: updatedProduct });
  } catch (error) {
    console.error('Error updating product status:', error);
    res.status(500).json({ message: 'Server error updating product status.' });
  }
});

// GET all orders (for admin)
app.get('/api/admin/orders', async (req, res) => {
  try {
    const orders = await Order.find({}).populate('user', 'name email').sort({ createdAt: -1 });
    res.status(200).json(orders);
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ message: 'Server error fetching orders.' });
  }
});

// PUT (update) an order's status (for admin)
app.put('/api/admin/orders/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status || !['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status provided.' });
    }

    const updatedOrder = await Order.findByIdAndUpdate(id, { status }, { returnDocument: 'after' });
    if (!updatedOrder) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    // Create a notification for the buyer
    if (status === 'Processing' || status === 'Shipped' || status === 'Delivered' || status === 'Cancelled') {
      const notificationMessage = `An update on your order #${updatedOrder._id.toString().slice(-6)}: The status is now ${status}.`;
      const newNotification = new Notification({
        user: updatedOrder.user,
        message: notificationMessage,
        link: '/profile/purchases'
      });
      await newNotification.save();
    }

    res.status(200).json({ message: 'Order status updated successfully!', order: updatedOrder });
  } catch (error) {
    console.error('Error updating order status:', error);
    res.status(500).json({ message: 'Server error updating order status.' });
  }
});

// POST a new review for a product
app.post('/api/products/:productId/reviews', async (req, res) => {
  try {
    const { productId } = req.params;
    const { userId, name, rating, comment, orderId } = req.body;

    if (!userId || !name || !rating || !comment) {
      return res.status(400).json({ message: 'User ID, name, rating, and comment are required.' });
    }

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    // Add the new review
    const newReview = { user: userId, name, rating: Number(rating), comment, createdAt: new Date() };
    product.reviews.push(newReview);

    // Recalculate average rating
    product.reviewCount = product.reviews.length;
    product.averageRating = product.reviews.reduce((acc, item) => item.rating + acc, 0) / product.reviews.length;

    await product.save();

    // Mark the item in the order as reviewed
    if (orderId) {
      await Order.updateOne({ _id: orderId, 'items.product._id': productId }, { $set: { 'items.$.isReviewed': true } });
    }

    res.status(201).json({ message: 'Review added successfully!', product });
  } catch (error) {
    console.error('Error adding review:', error);
    res.status(500).json({ message: 'Server error adding review.' });
  }
});

// POST to request store owner role
app.post('/api/users/:id/request-store-owner', async (req, res) => {
  try {
    const { address, location } = req.body;
    const { id } = req.params;
    // In a real app, you'd verify the logged-in user matches this ID
    const updatedUser = await User.findByIdAndUpdate(
      id, { role: 'store-owner', status: 'pending', address, location },
      { returnDocument: 'after' }
    ).select('-password');

    res.status(200).json({ message: 'Request to become a store owner has been submitted.', user: updatedUser });
  } catch (error) {
    console.error('Error requesting store owner role:', error);
    res.status(500).json({ message: 'Server error during role request.' });
  }
});

// GET a single user's public profile (for store pages)
app.get('/api/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    // Only select public data, excluding sensitive fields
    const user = await User.findById(id).select('name createdAt profileImageUrl location');
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }
    res.status(200).json(user);
  } catch (error) {
    console.error('Error fetching user profile:', error);
    res.status(500).json({ message: 'Server error fetching user profile.' });
  }
});

// PUT to update a user's own profile
app.put('/api/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, password, profileImageUrl } = req.body; 

    if (!name) {
      return res.status(400).json({ message: 'Name is required.' });
    }

    const updateData = { name };
    if (typeof profileImageUrl !== 'undefined') {
      updateData.profileImageUrl = profileImageUrl;
    }

    if (password) {
      const salt = await bcrypt.genSalt(10);
      updateData.password = await bcrypt.hash(password, salt);
    }

    const user = await User.findByIdAndUpdate(id, updateData, { returnDocument: 'after' });

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }
    
    const userPayload = { id: user._id, name: user.name, email: user.email, role: user.role, status: user.status, profileImageUrl: user.profileImageUrl };

    res.status(200).json({ message: 'Profile updated successfully!', user: userPayload });
  } catch (error) {
    console.error('Error updating user profile:', error);
    res.status(500).json({ message: 'Server error updating user profile.' });
  }
});

// DELETE a user's store
app.delete('/api/users/:id/store', async (req, res) => {
  try {
    const { id } = req.params;
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ message: 'Password is required for confirmation.' });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Incorrect password.' });
    }

    // Revert user role and clear store-related info
    user.role = 'customer';
    user.status = 'approved'; // Reset status
    user.address = undefined;
    user.location = undefined;
    await user.save();

    // Delete all products owned by this user
    await Product.deleteMany({ owner: id });

    const userPayload = { id: user._id, name: user.name, email: user.email, role: user.role, status: user.status, profileImageUrl: user.profileImageUrl };
    res.status(200).json({ message: 'Store and all associated products have been deleted. Your account is now a customer account.', user: userPayload });
  } catch (error) {
    console.error('Error deleting store:', error);
    res.status(500).json({ message: 'Server error during store deletion.' });
  }
});

// 6. Login Endpoint
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    // Find user by email
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: 'Invalid credentials.' });
    }

    // Compare password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials.' });
    }

    res.status(200).json({ message: 'Login successful!', user: { id: user._id, name: user.name, email: user.email, role: user.role, status: user.status, profileImageUrl: user.profileImageUrl } });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error during login.' });
  }
});

// GET orders for a specific user
app.get('/api/orders', async (req, res) => {
  const { userId } = req.query;
  if (!userId) {
    return res.status(400).json({ message: 'User ID is required.' });
  }
  try {
    const orders = await Order.find({ user: userId }).sort({ createdAt: -1 });
    res.status(200).json(orders);
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching orders.' });
  }
});

// PUT to update an order's status (for vendors/admins)
app.put('/api/orders/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    // In a real app, we'd also verify that the logged-in user is a vendor for this order.
    if (!status || !['Pending', 'Processing', 'Ready for Pickup', 'Out for Delivery', 'Delivered', 'Completed', 'Cancelled'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status provided.' });
    }
    
    const updatedOrder = await Order.findByIdAndUpdate(id, { status }, { returnDocument: 'after' });
    if (!updatedOrder) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    // Notify the buyer in real-time about the status change
    const buyerSocketId = userSocketMap[updatedOrder.user.toString()];
    if (buyerSocketId) {
      io.to(buyerSocketId).emit('orderStatusUpdate', updatedOrder);
    }

    res.status(200).json({ message: 'Order status updated successfully!', order: updatedOrder });
  } catch (error) {
    console.error('Error updating order status:', error);
    res.status(500).json({ message: 'Server error updating order status.' });
  }
});

// GET available orders for couriers
app.get('/api/orders/available', async (req, res) => {
  try {
    // In a real app, this should be protected for couriers only
    const availableOrders = await Order.find({ status: 'Ready for Pickup' })
      .populate('user', 'name address')
      .sort({ createdAt: 'asc' });
    res.status(200).json(availableOrders);
  } catch (error) {
    console.error('Error fetching available orders:', error);
    res.status(500).json({ message: 'Server error fetching available orders.' });
  }
});

// GET orders assigned to a specific courier
app.get('/api/courier/orders', async (req, res) => {
  const { courierId } = req.query;
  if (!courierId) {
    return res.status(400).json({ message: 'Courier ID is required.' });
  }
  try {
    const assignedOrders = await Order.find({ courier: courierId, status: { $in: ['Out for Delivery', 'Delivered'] } })
      .populate('user', 'name address')
      .sort({ createdAt: -1 });
    res.status(200).json(assignedOrders);
  } catch (error) {
    console.error('Error fetching courier orders:', error);
    res.status(500).json({ message: 'Server error fetching courier orders.' });
  }
});

// PUT for a courier to accept an order
app.put('/api/orders/:id/accept', async (req, res) => {
  try {
    const { id } = req.params;
    const { courierId } = req.body;
    const updatedOrder = await Order.findByIdAndUpdate(
      id,
      { courier: courierId, status: 'Out for Delivery' },
      { new: true }
    );

    // Notify the buyer in real-time that their order is out for delivery
    const buyerSocketId = userSocketMap[updatedOrder.user.toString()];
    if (buyerSocketId) {
      io.to(buyerSocketId).emit('orderStatusUpdate', updatedOrder);
    }
    res.status(200).json(updatedOrder);
  } catch (error) {
    res.status(500).json({ message: 'Server error accepting order.' });
  }
});

// PUT to confirm delivery by the buyer
app.put('/api/orders/:id/confirm-delivery', async (req, res) => {
  try {
    const { id } = req.params;
    // In a real app, verify req.user.id matches order.user
    const updatedOrder = await Order.findByIdAndUpdate(id, { status: 'Completed' }, { new: true }).populate('items.product');
    if (!updatedOrder) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    // Notify relevant sellers that the order is completed
    if (updatedOrder) {
      const vendorIds = [...new Set(updatedOrder.items.map(item => String(item.product.owner)))];
      for (const vendorId of vendorIds) {
        const sellerSocketId = userSocketMap[vendorId];
        if (sellerSocketId) {
          io.to(sellerSocketId).emit('orderStatusUpdate', updatedOrder);
        }
      }
    }
    res.status(200).json({ message: 'Delivery confirmed!', order: updatedOrder });
  } catch (error) {
    res.status(500).json({ message: 'Server error confirming delivery.' });
  }
});

// GET orders for a specific vendor
app.get('/api/orders/vendor/:vendorId', async (req, res) => {
  try {
    const { vendorId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(vendorId)) {
      return res.status(400).json({ message: 'Invalid vendor ID.' });
    }

    const allOrders = await Order.find({})
      .populate('user', 'name email') // Populate the buyer's info
      .sort({ createdAt: -1 });

    const vendorOrders = allOrders.filter(order => 
      order.items.some(item => {
        // FIXED: This robust filter handles all cases and prevents crashes.
        if (!item.product || !item.product.owner) {
          return false;
        }
        const owner = item.product.owner;
        const ownerId = owner._id || owner; // Handles populated object or raw ID
        return String(ownerId) === vendorId;
      }));

    res.status(200).json(vendorOrders);
  } catch (error) {
    console.error('Error fetching vendor orders:', error);
    res.status(500).json({ message: 'Server error fetching vendor orders.' });
  }
});

// GET financial stats for a vendor
app.get('/api/vendor/:vendorId/stats', async (req, res) => {
  try {
    const { vendorId } = req.params;

    // Find all orders that contain products from this vendor
    const orders = await Order.find({ 'items.product.owner': vendorId });

    let totalRevenue = 0;
    let pendingBalance = 0;

    orders.forEach(order => {
      order.items.forEach(item => {
        // Ensure the product and its owner exist to avoid errors
        if (item.product && item.product.owner) {
          const ownerId = String(item.product.owner._id || item.product.owner);
          if (ownerId === vendorId) {
            const itemTotal = item.product.price * item.quantity;
            if (order.status === 'Completed') {
              totalRevenue += itemTotal;
            } else if (order.status !== 'Cancelled' && order.status !== 'Pending') {
              // Consider anything in-progress as pending
              pendingBalance += itemTotal;
            }
          }
        }
      });
    });

    res.status(200).json({ totalRevenue, pendingBalance });
  } catch (error) {
    console.error('Error fetching vendor stats:', error);
    res.status(500).json({ message: 'Server error fetching vendor stats.' });
  }
});

// NOTIFICATION Endpoints

// GET notifications for a user
app.get('/api/notifications/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const notifications = await Notification.find({ user: userId }).sort({ createdAt: -1 });
    res.status(200).json(notifications);
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ message: 'Server error fetching notifications.' });
  }
});

// PUT to mark a notification as read
app.put('/api/notifications/:notificationId/read', async (req, res) => {
  try {
    const { notificationId } = req.params;
    const notification = await Notification.findByIdAndUpdate(notificationId, { isRead: true }, { returnDocument: 'after' });
    if (!notification) {
      return res.status(404).json({ message: 'Notification not found.' });
    }
    res.status(200).json({ message: 'Notification marked as read.', notification });
  } catch (error) {
    res.status(500).json({ message: 'Server error marking notification as read.' });
  }
});

// POST a new order
app.post('/api/orders', async (req, res) => {
  try {
    const { userId, items, shippingDetails } = req.body;

    if (!userId || !items || items.length === 0 || !shippingDetails) {
      return res.status(400).json({ message: 'User ID, items, and shipping details are required.' });
    }

    let totalAmount = 0;
    const productIds = items.map(item => item.product._id);
    const products = await Product.find({ '_id': { $in: productIds } });

    // Server-side price calculation and stock check
    for (const item of items) {
      const product = products.find(p => p._id.toString() === item.product._id);
      if (!product) {
        return res.status(404).json({ message: `Product with ID ${item.product._id} not found.` });
      }
      if (product.stock < item.quantity) {
        return res.status(400).json({ message: `Not enough stock for ${product.name}.` });
      }
      totalAmount += product.price * item.quantity;
    }

    const order = new Order({ user: userId, items, totalAmount, shippingDetails });
    const savedOrder = await order.save();

    // Decrease stock for each product
    for (const item of items) {
      await Product.updateOne(
        { _id: item.product._id },
        { $inc: { stock: -item.quantity } }
      );
    }

    // Send response to the user first
    res.status(201).json({ message: 'Order created successfully!', order: savedOrder });

    // Then, create notifications in the background
    try {
        // Notify the buyer
        const buyerNotification = new Notification({
            user: userId,
            message: `Your order #${savedOrder._id.toString().slice(-6)} has been placed successfully!`,
            link: '/profile/purchases'
        });
        await buyerNotification.save();

        // Notify the vendors
        const vendorIds = [...new Set(items.map(item => String(item.product.owner?._id || item.product.owner)))];
        for (const vendorId of vendorIds) {
            const vendorNotification = new Notification({
                user: vendorId,
                message: `You have a new order! Order #${savedOrder._id.toString().slice(-6)}`,
                link: '/store-dashboard/orders'
            });
            await vendorNotification.save();
        }
    } catch (notificationError) {
        console.error('Failed to create notifications for new order:', notificationError);
    }

  } catch (error) {
    console.error('Error creating order:', error);
    res.status(500).json({ message: 'Server error creating order.' });
  }
});

// CHAT API Endpoints

// Get conversations for a user
app.get('/api/conversations/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const conversations = await Conversation.find({ participants: userId })
      .populate('participants', 'name profileImageUrl')
      .sort({ updatedAt: -1 });
    res.status(200).json(conversations);
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching conversations.' });
  }
});

// Get messages for a conversation
app.get('/api/messages/:conversationId', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const messages = await Message.find({ conversationId }).sort({ createdAt: 'asc' });
    res.status(200).json(messages);
  } catch (error) {
    res.status(500).json({ message: 'Server error fetching messages.' });
  }
});

// Start or get a conversation
app.post('/api/conversations', async (req, res) => {
  try {
    const { senderId, receiverId } = req.body;
    let conversation = await Conversation.findOne({
      participants: { $all: [senderId, receiverId] },
    }).populate('participants', 'name profileImageUrl');

    if (!conversation) {
      const newConversation = new Conversation({
        participants: [senderId, receiverId],
      });
      conversation = await newConversation.save();
      conversation = await Conversation.findById(conversation._id).populate('participants', 'name profileImageUrl');
    }
    res.status(200).json(conversation);
  } catch (error) {
    res.status(500).json({ message: 'Server error starting conversation.' });
  }
});

// SOCKET.IO LOGIC
const userSocketMap = {}; // { userId: socketId }

io.on('connection', (socket) => {
  const userId = socket.handshake.query.userId;
  if (userId && typeof userId === 'string') {
    userSocketMap[userId] = socket.id;
  }

  socket.on('sendMessage', async ({ conversationId, senderId, receiverId, text }) => {
    const newMessage = new Message({ conversationId, sender: senderId, receiver: receiverId, text });
    await newMessage.save();
    await Conversation.findByIdAndUpdate(conversationId, { lastMessage: { text, sender: senderId, createdAt: new Date() } }, { returnDocument: 'after' });
    const receiverSocketId = userSocketMap[receiverId];
    if (receiverSocketId) io.to(receiverSocketId).emit('receiveMessage', newMessage); // Send to receiver
  });

  socket.on('disconnect', () => {
    for (const id in userSocketMap) if (userSocketMap[id] === socket.id) delete userSocketMap[id];
  });
});

// 7. Start Server with Socket.IO
server.listen(PORT, () => {
  console.log(`Backend server is listening on http://localhost:${PORT}`);
});