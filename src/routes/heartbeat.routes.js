import { Router } from 'express';
import db from '../config/db.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

//  Extract domain from URL
function extractDomain(url) {
    try {
        const urlObj = new URL(url);
        return urlObj.hostname.replace('www.', '');
    } catch {
        return 'unknown';
    }
}

//  /api/heartbeats/batch
router.post('/batch', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const { heartbeats } = req.body;

        //  Validate
        if (!Array.isArray(heartbeats) || heartbeats.length === 0) {
            return res.status(400).json({
                error: 'heartbeats must be a non-empty array',
            });
        }

        if (heartbeats.length > 100) {
            return res.status(400).json({
                error: 'Maximum 100 heartbeats per batch',
            });
        }

        //  Build bulk insert query
        const values = [];
        const placeholders = [];
        let paramIndex = 1;

        for (const hb of heartbeats) {
            if (!hb.url) continue;

            const domain = extractDomain(hb.url);

            placeholders.push(
                `($${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++}, $${paramIndex++})`
            );

            values.push(
                userId,
                domain,
                hb.url,
                hb.title || '',
                hb.isActive !== false
            );
        }

        if (placeholders.length === 0) {
            return res.status(400).json({ error: 'No valid heartbeats' });
        }

        // Insert all at once
        const query = `
            INSERT INTO heartbeats (user_id, domain, url, title, is_active)
            VALUES ${placeholders.join(', ')}
            RETURNING id
        `;

        const result = await db.query(query, values);

        //  Respond
        res.status(201).json({
            message: 'Heartbeats recorded',
            count: result.rows.length,
        });

    } catch (error) {
        console.error('Heartbeat error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

//  /api/heartbeats/test — see stored data
router.get('/test', authenticate, async (req, res) => {
    try {
        const result = await db.query(
            `SELECT domain, url, title, is_active, created_at
             FROM heartbeats
             WHERE user_id = $1
             ORDER BY created_at DESC
             LIMIT 20`,
            [req.user.id]
        );

        res.json({
            count: result.rows.length,
            heartbeats: result.rows,
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

export default router;