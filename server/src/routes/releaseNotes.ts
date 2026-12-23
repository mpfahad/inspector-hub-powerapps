import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { releasesForRole } from '../services/releaseNotes.js';

const router = Router();
router.use(authMiddleware);

router.get('/', (req, res) => {
  res.json(releasesForRole(req.user!.role));
});

export default router;
