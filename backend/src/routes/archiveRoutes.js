import { Router } from 'express';
import { sendSuccess } from '../utils/response.js';

const router = Router();

router.get('/status', (req, res) => {
  sendSuccess(res, { message: 'MYЯSEA Archive router ready' });
});

export default router;
