
import { supabaseAuth } from '../lib/supabase.js';

export async function requireAuth(req, res, next) {
  try {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: 'Authentication token required.'
      });
    }

    const token = authorization.slice(7);

    const { data, error } = await supabaseAuth.auth.getUser(token);

    if (error || !data.user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired login session.'
      });
    }

    req.user = data.user;
    next();
  } catch (error) {
    console.error('Authentication error:', error);

    res.status(500).json({
      success: false,
      error: 'Authentication could not be completed.'
    });
  }
}
