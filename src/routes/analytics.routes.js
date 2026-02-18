import { Router } from 'express';
import db from '../config/db.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

// Helper: format seconds to readable string
function formatSeconds(totalSeconds) {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);

    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
}

// GET /api/analytics/daily?date=2026-02-18
router.get('/daily', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;

        // If no date provided, use today
        const date = req.query.date || new Date().toISOString().split('T')[0];

        // Count heartbeats per domain for this date
        // Each heartbeat = 30 seconds
        const result = await db.query(
            `SELECT
                h.domain,
                COUNT(*) as heartbeat_count,
                COUNT(*) * 30 as total_seconds,
                COUNT(CASE WHEN h.is_active = true THEN 1 END) * 30 as active_seconds,
                c.name as category,
                c.color as category_color
             FROM heartbeats h
             LEFT JOIN domain_categories dc
                ON dc.user_id = h.user_id AND dc.domain = h.domain
             LEFT JOIN categories c
                ON dc.category_id = c.id
             WHERE h.user_id = $1
               AND h.created_at::date = $2
             GROUP BY h.domain, c.name, c.color
             ORDER BY total_seconds DESC`,
            [userId, date]
        );

        // Calculate totals
        let totalSeconds = 0;
        let productiveSeconds = 0;
        let distractingSeconds = 0;

        const domains = result.rows.map(row => {
            const seconds = parseInt(row.total_seconds);
            totalSeconds += seconds;

            if (row.category === 'productive') productiveSeconds += seconds;
            if (row.category === 'distracting') distractingSeconds += seconds;

            return {
                domain: row.domain,
                total_seconds: seconds,
                formatted_time: formatSeconds(seconds),
                category: row.category || 'neutral',
                category_color: row.category_color || '#f59e0b',
            };
        });

        res.json({
            date,
            total_time: formatSeconds(totalSeconds),
            total_seconds: totalSeconds,
            productive_time: formatSeconds(productiveSeconds),
            distracting_time: formatSeconds(distractingSeconds),
            domain_count: domains.length,
            domains,
        });

    } catch (error) {
        console.error('Analytics error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/analytics/productivity?date=2026-02-18
router.get('/productivity', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const date = req.query.date || new Date().toISOString().split('T')[0];

        const result = await db.query(
            `SELECT
                COALESCE(SUM(CASE WHEN c.name = 'productive' THEN 1 ELSE 0 END), 0) * 30
                    as productive_seconds,
                COALESCE(SUM(CASE WHEN c.name = 'distracting' THEN 1 ELSE 0 END), 0) * 30
                    as distracting_seconds,
                COALESCE(SUM(CASE WHEN c.name = 'neutral' OR c.name IS NULL THEN 1 ELSE 0 END), 0) * 30
                    as neutral_seconds,
                COUNT(*) * 30 as total_seconds
             FROM heartbeats h
             LEFT JOIN domain_categories dc
                ON dc.user_id = h.user_id AND dc.domain = h.domain
             LEFT JOIN categories c
                ON dc.category_id = c.id
             WHERE h.user_id = $1
               AND h.created_at::date = $2
               AND h.is_active = true`,
            [userId, date]
        );

        const data = result.rows[0];
        const total = parseInt(data.total_seconds) || 1;
        const productive = parseInt(data.productive_seconds) || 0;
        const distracting = parseInt(data.distracting_seconds) || 0;
        const neutral = parseInt(data.neutral_seconds) || 0;

        // Score: 0 to 100
        const score = Math.max(0, Math.min(100,
            Math.round(((productive - distracting * 0.5) / total) * 100)
        ));

        res.json({
            date,
            score,
            productive_time: formatSeconds(productive),
            distracting_time: formatSeconds(distracting),
            neutral_time: formatSeconds(neutral),
            total_time: formatSeconds(total),
            breakdown: {
                productive_percentage: Math.round((productive / total) * 100),
                distracting_percentage: Math.round((distracting / total) * 100),
                neutral_percentage: Math.round((neutral / total) * 100),
            },
        });

    } catch (error) {
        console.error('Productivity error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;