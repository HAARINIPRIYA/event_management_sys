const express = require('express');
const router = express.Router();
const Event = require('../models/Event');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: function(req, file, cb) {
        const uploadDir = path.join(__dirname, '..', 'uploads');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: function(req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, uniqueSuffix + ext);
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

// Get all events
router.get('/', async (req, res) => {
    try {
        const events = await Event.find().sort({ date: 1 });
        res.json(events);
    } catch (error) {
        console.error('Error fetching events:', error);
        res.status(500).json({ message: error.message });
    }
});

// Get single event
router.get('/:id', async (req, res) => {
    try {
        const event = await Event.findById(req.params.id);
        
        if (!event) {
            return res.status(404).json({ message: 'Event not found' });
        }
        
        res.json(event);
    } catch (error) {
        console.error('Error fetching event:', error);
        res.status(500).json({ message: error.message });
    }
});

// Create new event - FIX THIS ROUTE
router.post('/', upload.single('image'), async (req, res) => {
    try {
        console.log('Request body:', req.body);
        if (req.file) {
            console.log('Request file:', req.file);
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
        
        // Create a new event directly instead of using safeUpdate
        const newEvent = new Event({
            name,
            date,
            location,
            desc,
            maxParticipants: parseInt(maxParticipants),
            organizer: organizer || 'Admin',
            imageUrl: `http://localhost:${process.env.PORT || 3000}/uploads/${req.file.filename}`,
            participants: []
        });
        
        // Save to database
        const savedEvent = await newEvent.save();
        
        res.status(201).json({ 
            message: 'Event created successfully', 
            event: savedEvent 
        });
    } catch (error) {
        console.error('Error in POST /events:', error);
        res.status(500).json({ message: error.message });
    }
});

// Update event - PATCH route
router.patch('/:id', upload.single('image'), async (req, res) => {
    try {
        const { id } = req.params;
        console.log(`Received PATCH request for event ID: ${id}`);
        
        // Get the update data from the request body
        const updateData = { ...req.body };
        
        // If a new image is uploaded, update the imageUrl
        if (req.file) {
            console.log(`New image uploaded: ${req.file.filename}`);
            
            // Find the event to get the old image URL
            const event = await Event.findEventById(id);
            if (!event) {
                return res.status(404).json({ message: 'Event not found' });
            }
            
            // Delete the old image if it exists
            if (event.imageUrl) {
                try {
                    const imagePath = event.imageUrl.split('/uploads/')[1];
                    if (imagePath) {
                        const fullPath = path.join(__dirname, '..', 'uploads', imagePath);
                        if (fs.existsSync(fullPath)) {
                            fs.unlinkSync(fullPath);
                            console.log(`Deleted old image: ${fullPath}`);
                        }
                    }
                } catch (err) {
                    console.error('Error deleting old image file:', err);
                }
            }
            
            // Set the new image URL
            updateData.imageUrl = `http://localhost:${process.env.PORT || 3000}/uploads/${req.file.filename}`;
        }
        
        // Use the new updateEvent method
        const updatedEvent = await Event.updateEvent(id, updateData);
        
        res.json({ 
            message: 'Event updated successfully', 
            event: updatedEvent 
        });
    } catch (error) {
        console.error('Error updating event:', error);
        
        if (error.message === 'Event not found' || error.message === 'Invalid event ID format') {
            return res.status(404).json({ message: error.message });
        }
        
        res.status(500).json({ message: error.message });
    }
});

// Delete event
router.delete('/:id', async (req, res) => {
    try {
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
                    const fullPath = path.join(__dirname, '..', 'uploads', imagePath);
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
        
        // Delete the event directly instead of using safeDelete
        await Event.findByIdAndDelete(id);
        
        res.json({ message: 'Event deleted successfully' });
    } catch (error) {
        console.error('Error deleting event:', error);
        res.status(500).json({ message: error.message });
    }
});

// Add a new route to get all users
router.get('/users/all', async (req, res) => {
    try {
        const User = require('../models/User');
        
        // Get pagination parameters
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;
        
        // Get total count
        const total = await User.countDocuments();
        
        // Get users with pagination
        const users = await User.find()
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit);
        
        // Transform user data for the frontend
        const transformedUsers = users.map(user => ({
            id: user._id,
            name: user.name,
            email: user.email,
            registrationDate: user.createdAt,
            status: 'active', // You can add a status field to your User model if needed
            eventsRegistered: user.registeredEvents ? user.registeredEvents.length : 0
        }));
        
        res.json({
            users: transformedUsers,
            total,
            page,
            limit,
            pages: Math.ceil(total / limit)
        });
    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ message: error.message });
    }
});

// Get single user by ID
router.get('/users/:id', async (req, res) => {
    try {
        const User = require('../models/User');
        const user = await User.findById(req.params.id);
        
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        
        // Transform user data for the frontend
        const userData = {
            id: user._id,
            name: user.name,
            email: user.email,
            createdAt: user.createdAt,
            registeredEvents: user.registeredEvents || [],
            status: 'active' // You can add a status field to your User model if needed
        };
        
        res.json(userData);
    } catch (error) {
        console.error('Error fetching user:', error);
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;