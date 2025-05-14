const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const Event = require('./models/Event');
const User = require('./models/User');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
    origin: '*', // Allow all origins for development
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// MongoDB connection with retry mechanism
const connectWithRetry = async () => {
    const maxRetries = 5;
    let retries = 0;

    while (retries < maxRetries) {
        try {
            await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/eventManagement', {
                useNewUrlParser: true,
                useUnifiedTopology: true,
                serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of 30s
            });
            console.log('MongoDB connected successfully');
            
            // Add connection error handler
            mongoose.connection.on('error', (err) => {
                console.error('MongoDB connection error:', err);
                console.log('Attempting to reconnect to MongoDB...');
                setTimeout(connectWithRetry, 5000); // Retry after 5 seconds
            });

            break; // Exit the loop if connection is successful
        } catch (err) {
            retries += 1;
            console.error(`MongoDB connection attempt ${retries} failed:`, err.message);
            
            if (retries === maxRetries) {
                console.error('Failed to connect to MongoDB after maximum retries. Please check your internet connection and server status.');
                process.exit(1);
            }
            
            // Wait for 5 seconds before retrying
            await new Promise(resolve => setTimeout(resolve, 5000));
        }
    }
};

connectWithRetry();

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: function(req, file, cb) {
        const uploadDir = path.join(__dirname, 'uploads');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: function(req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, file.fieldname + '-' + uniqueSuffix + ext);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
    fileFilter: function(req, file, cb) {
        const allowedTypes = /jpeg|jpg|png|gif/;
        const ext = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        
        if (ext && mimetype) {
            return cb(null, true);
        } else {
            cb(new Error('Only image files are allowed!'));
        }
    }
});

// Create event route
app.post('/api/direct-events', upload.single('image'), async (req, res) => {
    try {
        // Check connection status
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({ 
                message: 'Network error: Please check your internet connection and server status' 
            });
        }
        
        const { name, date, location, desc, maxParticipants, organizer } = req.body;
        
        // Validate required fields
        if (!name || !date || !location || !desc || !maxParticipants) {
            return res.status(400).json({ message: 'All fields are required' });
        }
        
        // Ensure we have an image
        if (!req.file) {
            return res.status(400).json({ message: 'Event image is required' });
        }
        
        // Create the event
        const newEvent = new Event({
            name,
            date,
            location,
            desc,
            maxParticipants,
            organizer: organizer || 'Admin',
            imageUrl: `http://localhost:${PORT}/uploads/${req.file.filename}`,
            participants: []
        });
        
        // Save to database
        const savedEvent = await newEvent.save();
        
        res.status(201).json({ 
            message: 'Event created successfully', 
            event: savedEvent 
        });
    } catch (error) {
        console.error('Error creating event:', error);
        res.status(500).json({ message: error.message });
    }
});

// Routes
app.use('/api/events', require('./routes/eventRoutes'));

// User routes
app.post('/api/users/register', async (req, res) => {
    try {
        const { name, email } = req.body;
        
        if (!name || !email) {
            return res.status(400).json({ message: 'Name and email are required' });
        }
        
        const user = await User.findOrCreate({ name, email });
        res.status(201).json({ 
            message: 'User registered successfully',
            user: {
                name: user.name,
                email: user.email,
                id: user._id
            }
        });
    } catch (error) {
        console.error('Error registering user:', error);
        res.status(500).json({ message: error.message });
    }
});

// Register user for an event
app.post('/api/users/register-event', async (req, res) => {
    try {
        const { name, email, eventId, eventName } = req.body;
        
        if (!name || !email || !eventId || !eventName) {
            return res.status(400).json({ message: 'All fields are required' });
        }
        
        // First, ensure the user exists
        const user = await User.findOrCreate({ name, email });
        
        // Then register for the event in the User collection
        await User.registerForEvent(email, { eventId, eventName });
        
        // Also register in the Event collection - fix the parameter format
        await Event.registerParticipant(eventId, email);
        
        res.status(201).json({ 
            message: 'Successfully registered for event',
            eventName,
            user: {
                name: user.name,
                email: user.email
            }
        });
    } catch (error) {
        console.error('Error registering for event:', error);
        if (error.message.includes('already registered') || error.message.includes('maximum capacity')) {
            return res.status(400).json({ message: error.message });
        }
        res.status(500).json({ message: error.message });
    }
});

// Unregister user from an event
app.post('/api/users/unregister-event', async (req, res) => {
    try {
        const { email, eventId } = req.body;
        
        if (!email || !eventId) {
            return res.status(400).json({ message: 'Email and event ID are required' });
        }
        
        // Unregister from User collection
        await User.unregisterFromEvent(email, eventId);
        
        // Also unregister from Event collection
        await Event.cancelRegistration(eventId, email);
        
        res.json({ message: 'Successfully unregistered from event' });
    } catch (error) {
        console.error('Error unregistering from event:', error);
        if (error.message === 'User not found' || error.message === 'Not registered for this event') {
            return res.status(404).json({ message: error.message });
        }
        res.status(500).json({ message: error.message });
    }
});

// Get user's registered events
app.get('/api/users/:email/events', async (req, res) => {
    try {
        const { email } = req.params;
        
        if (!email) {
            return res.status(400).json({ message: 'Email is required' });
        }
        
        const events = await User.getRegisteredEvents(email);
        res.json(events);
    } catch (error) {
        console.error('Error fetching user events:', error);
        if (error.message === 'User not found') {
            return res.status(404).json({ message: error.message });
        }
        res.status(500).json({ message: error.message });
    }
});

// Get all events
app.get('/api/direct-events', async (req, res) => {
    try {
        // Check connection status
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({ 
                message: 'Network error: Please check your internet connection and server status' 
            });
        }
        
        const events = await Event.find().sort({ date: 1 });
        res.json(events);
    } catch (error) {
        console.error('Error fetching events:', error);
        res.status(500).json({ message: error.message });
    }
});

// Get single event
app.get('/api/direct-events/:id', async (req, res) => {
    try {
        // Check connection status
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({ 
                message: 'Network error: Please check your internet connection and server status' 
            });
        }
        
        const { id } = req.params;
        const event = await Event.findById(id);
        
        if (!event) {
            return res.status(404).json({ message: 'Event not found' });
        }
        
        res.json(event);
    } catch (error) {
        console.error('Error fetching event:', error);
        res.status(500).json({ message: error.message });
    }
});

// Direct routes for editing and deleting events
// Edit event route
app.patch('/api/direct-events/:id', upload.single('image'), async (req, res) => {
    try {
        // Check connection status
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({ 
                message: 'Network error: Please check your internet connection and server status' 
            });
        }
        
        const { id } = req.params;
        const updateData = req.body;
        
        // Validate if event exists
        const event = await Event.findById(id);
        if (!event) {
            return res.status(404).json({ message: 'Event not found' });
        }
        
        // If a new image is uploaded, update the imageUrl
        if (req.file) {
            // Delete the old image if it exists
            if (event.imageUrl) {
                try {
                    const oldImagePath = event.imageUrl.split('/uploads/')[1];
                    if (oldImagePath) {
                        const fullPath = path.join(__dirname, 'uploads', oldImagePath);
                        if (fs.existsSync(fullPath)) {
                            fs.unlinkSync(fullPath);
                        }
                    }
                } catch (err) {
                    console.error('Error deleting old image file:', err);
                }
            }
            
            // Set the new image URL
            updateData.imageUrl = `http://localhost:${PORT}/uploads/${req.file.filename}`;
        }
        
        // Update the event
        const updatedEvent = await Event.findByIdAndUpdate(
            id,
            { ...updateData, lastUpdated: new Date() },
            { new: true, runValidators: true }
        );
        
        res.json({ 
            message: 'Event updated successfully', 
            event: updatedEvent 
        });
    } catch (error) {
        console.error('Error updating event:', error);
        res.status(500).json({ message: error.message });
    }
});

// Delete event route
app.delete('/api/direct-events/:id', async (req, res) => {
    try {
        // Check connection status
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({ 
                message: 'Network error: Please check your internet connection and server status' 
            });
        }
        
        const { id } = req.params;
        
        // Find the event to get image URL before deletion
        const event = await Event.findById(id);
        if (!event) {
            return res.status(404).json({ message: 'Event not found' });
        }
        
        // Delete associated image file if it exists
        if (event.imageUrl) {
            try {
                const imagePath = event.imageUrl.split('/uploads/')[1];
                if (imagePath) {
                    const fullPath = path.join(__dirname, 'uploads', imagePath);
                    if (fs.existsSync(fullPath)) {
                        fs.unlinkSync(fullPath);
                        console.log(`Deleted image file: ${fullPath}`);
                    }
                }
            } catch (err) {
                console.error('Error deleting image file:', err);
                // Continue with event deletion even if image deletion fails
            }
        }
        
        // Delete the event from database
        await Event.findByIdAndDelete(id);
        
        res.json({ message: 'Event deleted successfully' });
    } catch (error) {
        console.error('Error deleting event:', error);
        res.status(500).json({ message: error.message });
    }
});

// Route for retrying failed events
app.get('/api/retry-failed-events', async (req, res) => {
    try {
        const result = await Event.retryFailedOperations();
        res.json(result);
    } catch (error) {
        console.error('Error in retry-failed-events:', error);
        res.status(500).json({ message: error.message });
    }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    const dbStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
    res.json({
        status: 'ok',
        timestamp: new Date(),
        database: dbStatus
    });
});

// Check if a user is registered for an event
app.get('/api/users/check-registration', async (req, res) => {
    try {
        const { email, eventId } = req.query;
        
        if (!email || !eventId) {
            return res.status(400).json({ message: 'Email and eventId are required' });
        }
        
        const isRegistered = await User.isRegisteredForEvent(email, eventId);
        res.json({ isRegistered });
    } catch (error) {
        console.error('Error checking registration status:', error);
        res.status(500).json({ message: error.message });
    }
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    
    // Handle multer errors
    if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ message: 'File is too large. Maximum size is 5MB.' });
        }
        return res.status(400).json({ message: `Upload error: ${err.message}` });
    }
    
    if (err.name === 'MongoNetworkError' || err.name === 'MongooseServerSelectionError') {
        res.status(503).json({
            message: 'Database connection error',
            error: 'Please check your internet connection and server status'
        });
    } else {
        res.status(500).json({ message: 'Something went wrong!', error: err.message });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});