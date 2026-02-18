import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import db from './config/db.js';
import heartbeatsRoutes from './routes/heartbeat.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import authRoutes from './routes/auth.routes.js';
import { authenticate } from './middleware/auth.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// database and Health check
app.get('/health/db', async (req, res) => {
    try {
        const result = await db.query('SELECT NOW() as current_time');
    
    res.json({
        status: 'ok',
        database: 'Connected',
        timestamp: new Date().toISOString(),
    });
} catch(error) {
    res.status(500).json({
        status : 'error',
        database:'Disconnected',
        error: error.message
    });
}
});
console.log('JWT_SECRET is:', process.env.JWT_SECRET);


//Routes
app.use('/api/auth', authRoutes);
app.use('/api/heartbeats', heartbeatsRoutes)
app.use('/api/analytics', analyticsRoutes);




//Protected test route
app.get('/api/me', authenticate, ( req, res) => {
    res.json({
        message : 'You are authenticated',
        user: req.user,
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
});