const mongoose = require('mongoose');

const EventSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true
    },
    date: {
        type: Date,
        required: true
    },
    location: {
        type: String,
        required: true
    },
    desc: {
        type: String,
        required: true
    },
    maxParticipants: {
        type: Number,
        required: true
    },
    imageUrl: {
        type: String,
        required: true
    },
    participants: {
        type: [String],
        default: []
    },
    organizer: {
        type: String,
        default: 'Admin'
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    lastUpdated: {
        type: Date,
        default: Date.now
    }
});

// Add a static method to safely find an event by ID with better error handling
EventSchema.statics.findEventById = async function(id) {
    try {
        // Check if ID is valid MongoDB ObjectId
        if (!mongoose.Types.ObjectId.isValid(id)) {
            console.log(`Invalid event ID format: ${id}`);
            return null;
        }
        
        const event = await this.findById(id);
        if (!event) {
            console.log(`Event not found with ID: ${id}`);
        }
        return event;
    } catch (error) {
        console.error(`Error finding event with ID ${id}:`, error);
        return null;
    }
};

// Register participant method
EventSchema.statics.registerParticipant = async function(eventId, email) {
    try {
        const event = await this.findEventById(eventId);
        
        if (!event) {
            throw new Error('Event not found');
        }
        
        // Check if the event has reached capacity
        if (event.participants && event.participants.length >= event.maxParticipants) {
            throw new Error('Event has reached maximum capacity');
        }
        
        // Check if user is already registered
        if (event.participants && event.participants.includes(email)) {
            throw new Error('Already registered for this event');
        }
        
        // Add participant to the event
        event.participants.push(email);
        await event.save();
        
        return event;
    } catch (error) {
        throw error;
    }
};

// Cancel registration method
EventSchema.statics.cancelRegistration = async function(eventId, email) {
    try {
        const event = await this.findEventById(eventId);
        
        if (!event) {
            throw new Error('Event not found');
        }
        
        // Check if user is registered for this event
        const participantIndex = event.participants.indexOf(email);
        if (participantIndex === -1) {
            throw new Error('Not registered for this event');
        }
        
        // Remove participant from the event
        event.participants.splice(participantIndex, 1);
        await event.save();
        
        return event;
    } catch (error) {
        throw error;
    }
};

// Add a method for updating events with better error handling
EventSchema.statics.updateEvent = async function(id, updateData) {
    try {
        console.log(`Attempting to update event with ID: ${id}`);
        console.log('Update data:', updateData);
        
        // Check if ID is valid MongoDB ObjectId
        if (!mongoose.Types.ObjectId.isValid(id)) {
            console.log(`Invalid event ID format: ${id}`);
            throw new Error('Invalid event ID format');
        }
        
        // First check if the event exists
        const existingEvent = await this.findById(id);
        if (!existingEvent) {
            console.log(`Event not found with ID: ${id}`);
            throw new Error('Event not found');
        }
        
        // Process maxParticipants if it's a string
        if (updateData.maxParticipants && typeof updateData.maxParticipants === 'string') {
            updateData.maxParticipants = parseInt(updateData.maxParticipants);
        }
        
        // Update the event
        const updatedEvent = await this.findByIdAndUpdate(
            id,
            { ...updateData, lastUpdated: new Date() },
            { new: true, runValidators: true }
        );
        
        if (!updatedEvent) {
            throw new Error('Failed to update event');
        }
        
        console.log(`Successfully updated event: ${updatedEvent._id}`);
        return updatedEvent;
    } catch (error) {
        console.error(`Error updating event with ID ${id}:`, error);
        throw error;
    }
};

module.exports = mongoose.model('Event', EventSchema);