const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: true,
        unique: true
    },
    registeredEvents: [{
        eventId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Event'
        },
        eventName: String,
        registeredAt: {
            type: Date,
            default: Date.now
        }
    }],
    createdAt: {
        type: Date,
        default: Date.now
    }
});

// Find or create a user
UserSchema.statics.findOrCreate = async function(userData) {
    try {
        let user = await this.findOne({ email: userData.email });
        
        if (!user) {
            user = new this(userData);
            await user.save();
        } else if (userData.name && user.name !== userData.name) {
            // Update name if it has changed
            user.name = userData.name;
            await user.save();
        }
        
        return user;
    } catch (error) {
        throw error;
    }
};

// Register for an event
UserSchema.statics.registerForEvent = async function(email, eventData) {
    try {
        const user = await this.findOne({ email });
        
        if (!user) {
            throw new Error('User not found');
        }
        
        // Check if already registered
        const alreadyRegistered = user.registeredEvents.some(
            event => event.eventId.toString() === eventData.eventId
        );
        
        if (alreadyRegistered) {
            throw new Error('Already registered for this event');
        }
        
        user.registeredEvents.push({
            eventId: eventData.eventId,
            eventName: eventData.eventName,
            registeredAt: new Date()
        });
        
        await user.save();
        return user;
    } catch (error) {
        throw error;
    }
};

// Unregister from an event
UserSchema.statics.unregisterFromEvent = async function(email, eventId) {
    try {
        const user = await this.findOne({ email });
        
        if (!user) {
            throw new Error('User not found');
        }
        
        const eventIndex = user.registeredEvents.findIndex(
            event => event.eventId.toString() === eventId
        );
        
        if (eventIndex === -1) {
            throw new Error('Not registered for this event');
        }
        
        user.registeredEvents.splice(eventIndex, 1);
        await user.save();
        
        return user;
    } catch (error) {
        throw error;
    }
};

// Get all registered events for a user
UserSchema.statics.getRegisteredEvents = async function(email) {
    try {
        const user = await this.findOne({ email });
        
        if (!user) {
            throw new Error('User not found');
        }
        
        return user.registeredEvents;
    } catch (error) {
        throw error;
    }
};

// Check if a user is registered for an event
UserSchema.statics.isRegisteredForEvent = async function(email, eventId) {
    try {
        const user = await this.findOne({ email });
        
        if (!user) {
            return false;
        }
        
        return user.registeredEvents.some(
            event => event.eventId.toString() === eventId
        );
    } catch (error) {
        console.error('Error checking registration status:', error);
        return false;
    }
};

module.exports = mongoose.model('User', UserSchema);