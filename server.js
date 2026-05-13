// server.js

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const User = require('./models/User');
const Event = require('./models/Event');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production';

// =====================
// Middleware
// =====================
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve frontend static files
app.use(express.static(path.join(__dirname, 'HTML')));
app.use('/css', express.static(path.join(__dirname, 'CSS')));
app.use('/js', express.static(path.join(__dirname, 'JS')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// =====================
// MongoDB Connection
// =====================
const connectWithRetry = async () => {
    const mongoURI =
        process.env.MONGODB_URI ||
        "mongodb://localhost:27017/eventManagement";

    console.log("Connecting to MongoDB:", mongoURI);

    let retries = 0;
    const maxRetries = 10;

    while (retries < maxRetries) {
        try {
            await mongoose.connect(mongoURI, {
                serverSelectionTimeoutMS: 5000
            });

            console.log("✅ MongoDB connected successfully");
            
            // Handle connection errors after initial connection
            mongoose.connection.on('error', (err) => {
                console.error('❌ MongoDB connection error:', err);
            });

            mongoose.connection.on('disconnected', () => {
                console.warn('⚠️ MongoDB disconnected. Attempting to reconnect...');
            });

            mongoose.connection.on('reconnected', () => {
                console.log('✅ MongoDB reconnected');
            });

            return;

        } catch (err) {
            retries++;
            console.error(
                `❌ MongoDB connection failed (Attempt ${retries}/${maxRetries}). Retrying in 5 seconds...`,
                err.message
            );

            if (retries >= maxRetries) {
                console.error('❌ Max retries reached. Could not connect to MongoDB.');
                process.exit(1);
            }

            await new Promise(resolve => setTimeout(resolve, 5000));
        }
    }
};

connectWithRetry();
// =====================
// Multer Setup for File Upload
// =====================
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = path.join(__dirname, 'uploads');
        if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, file.fieldname + '-' + uniqueSuffix + ext);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|gif/;
        const ext = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        if (ext && mimetype) cb(null, true);
        else cb(new Error('Only image files are allowed!'));
    }
});

// =====================
// Auth Middleware
// =====================
const auth = (req, res, next) => {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ message: 'No token, authorization denied' });

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        res.status(401).json({ message: 'Token is not valid' });
    }
};

// =====================
// Routes
// =====================

// Default route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'HTML', 'index.html'));
});

// User registration
app.post('/api/users/register', async (req, res) => {
    try {
        const { name, email, username, password } = req.body;
        if (!name || !email || !username || !password) return res.status(400).json({ message: 'All fields required' });
        if (password.length < 6) return res.status(400).json({ message: 'Password too short' });

        const existingUser = await User.findOne({ $or: [{ email }, { username }] });
        if (existingUser) return res.status(400).json({ message: 'Email or username already exists' });

        const user = new User({ name, email, username, password });
        await user.save();

        const token = jwt.sign({ userId: user._id, username: user.username }, JWT_SECRET, { expiresIn: '24h' });

        res.status(201).json({ message: 'User registered successfully', token, user });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
});

// User login
app.post('/api/auth/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) return res.status(400).json({ message: 'All fields required' });

        const user = await User.findOne({ username });
        if (!user) return res.status(401).json({ message: 'Invalid credentials' });

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(401).json({ message: 'Invalid credentials' });

        const token = jwt.sign({ userId: user._id, username: user.username }, JWT_SECRET, { expiresIn: '24h' });
        res.json({ message: 'Login successful', token, user });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// Create event
app.post('/api/direct-events', auth, upload.single('image'), async (req, res) => {
    try {
        const { name, date, location, desc, maxParticipants } = req.body;
        if (!name || !date || !location || !desc || !maxParticipants) return res.status(400).json({ message: 'All fields required' });
        if (!req.file) return res.status(400).json({ message: 'Image required' });

        const newEvent = new Event({
            name,
            date,
            location,
            desc,
            maxParticipants,
            organizer: req.user.username,
            imageUrl: `/uploads/${req.file.filename}`,
            participants: []
        });

        const savedEvent = await newEvent.save();
        res.status(201).json({ message: 'Event created', event: savedEvent });
    } catch (error) {
        console.error('Event creation error:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
});

// Get all events
app.get('/api/direct-events', async (req, res) => {
    try {
        const events = await Event.find().sort({ date: 1 });
        res.json(events);
    } catch (error) {
        console.error('Fetch events error:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
});

// Get single event
app.get('/api/direct-events/:id', async (req, res) => {
    try {
        const event = await Event.findById(req.params.id);
        if (!event) return res.status(404).json({ message: 'Event not found' });
        res.json(event);
    } catch (error) {
        console.error('Fetch event error:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
});

// =====================
// Admin Dashboard Routes
// =====================

// Get all users with pagination
// NOTE: This endpoint is required by the admin dashboard. It should not require auth.
app.get('/api/events/users/all', async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        const users = await User.find()
            .skip(skip)
            .limit(limit)
            .sort({ createdAt: -1 });

        const total = await User.countDocuments();
        const pages = Math.ceil(total / limit);

        // Format users data
        const formattedUsers = await Promise.all(users.map(async (user) => {
            return {
                id: user._id.toString(),
                name: user.name,
                email: user.email,
                registrationDate: user.createdAt,
                status: 'Active',
                eventsRegistered: user.registeredEvents ? user.registeredEvents.length : 0
            };
        }));

        res.json({
            users: formattedUsers,
            total,
            pages,
            currentPage: page
        });
    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
});

// Get all users with pagination
app.get('/api/users/all', async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        const total = await User.countDocuments();
        const users = await User.find()
            .skip(skip)
            .limit(limit)
            .sort({ createdAt: -1 });

        const formattedUsers = users.map(user => ({
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            registrationDate: user.createdAt,
            status: 'Active',
            eventsRegistered: user.registeredEvents ? user.registeredEvents.length : 0
        }));

        res.json({
            users: formattedUsers,
            total,
            pages: Math.ceil(total / limit),
            currentPage: page
        });
    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
});

// Get registered user count
app.get('/api/users/count', async (req, res) => {
    try {
        const total = await User.countDocuments();
        res.json({ total });
    } catch (error) {
        console.error('Error fetching user count:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
});

// Get all events for admin
app.get('/api/events', async (req, res) => {
    try {
        const events = await Event.find().sort({ date: 1 });
        res.json(events);
    } catch (error) {
        console.error('Error fetching events:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
});

// Get registered events for a specific user
app.get('/api/users/:email/events', auth, async (req, res) => {
    try {
        const userEmail = req.params.email;

        const user = await User.findOne({ email: userEmail });
        if (!user) return res.status(404).json({ message: 'User not found' });

        // Get full event details for each registered event
        const events = [];
        if (user.registeredEvents && user.registeredEvents.length > 0) {
            for (const registeredEvent of user.registeredEvents) {
                const event = await Event.findById(registeredEvent.eventId);
                if (event) {
                    events.push({
                        ...event.toObject(),
                        registeredAt: registeredEvent.registeredAt
                    });
                }
            }
        }

        res.json({
            email: user.email,
            name: user.name,
            registeredEvents: events,
            totalEvents: events.length
        });
    } catch (error) {
        console.error('Error fetching user events:', error);
        res.status(500).json({ message: 'Server error', error: error.message });
    }
});

// =====================
// Student Event Registration Routes (used by HTML/user.html)
// =====================

// Check if user is already registered for an event
app.get('/api/users/check-registration', async (req, res) => {
    try {
        const { email, eventId } = req.query;
        if (!email || !eventId) {
            return res.status(400).json({ message: 'email and eventId are required' });
        }

        const isRegistered = await User.isRegisteredForEvent(email, eventId);
        return res.json({ isRegistered });
    } catch (error) {
        console.error('Error checking registration:', error);
        return res.status(500).json({ message: 'Server error', error: error.message });
    }
});

// Register a user for an event
app.post('/api/users/register-event', async (req, res) => {
    try {
        const { name, email, phone, eventId, eventName } = req.body;
        if (!name || !email || !eventId || !eventName) {
            return res.status(400).json({ message: 'Missing required fields' });
        }

        // Update/create user registration list
        await User.registerForEvent(email, { eventId, eventName });

        // Update event participants list
        await Event.registerParticipant(eventId, email);

        return res.status(201).json({ message: 'Registered successfully' });
    } catch (error) {
        console.error('Error registering for event:', error);

        if (error.message === 'Already registered for this event') {
            return res.status(400).json({ code: 'ALREADY_REGISTERED', message: error.message });
        }
        if (error.message === 'Event has reached maximum capacity') {
            return res.status(400).json({ code: 'EVENT_FULL', message: error.message });
        }
        if (error.message === 'Event not found' || error.message === 'User not found') {
            return res.status(404).json({ message: error.message });
        }

        return res.status(500).json({ message: 'Server error', error: error.message });
    }
});

// Unregister a user from an event
app.post('/api/users/unregister-event', async (req, res) => {
    try {
        const { userId, email, eventId } = req.body;
        const resolvedEmail = email || userId; // frontend sends userId: email

        if (!resolvedEmail || !eventId) {
            return res.status(400).json({ message: 'email/userId and eventId are required' });
        }

        // Remove from event participants list
        await Event.cancelRegistration(eventId, resolvedEmail);

        // Remove from user registeredEvents list
        await User.unregisterFromEvent(resolvedEmail, eventId);

        return res.json({ message: 'Unregistered successfully' });
    } catch (error) {
        console.error('Error unregistering from event:', error);

        if (error.message === 'Not registered for this event') {
            return res.status(400).json({ code: 'NOT_REGISTERED', message: error.message });
        }
        if (error.message === 'Event not found' || error.message === 'User not found') {
            return res.status(404).json({ message: error.message });
        }

        return res.status(500).json({ message: 'Server error', error: error.message });
    }
});

// =====================
// Start server
// =====================
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
});
