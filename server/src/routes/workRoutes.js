import { Router } from 'express';
import { asyncHandler } from '../middlewares/asyncHandler.js';
import {
  getWork,
  createJob,
  updateJob,
  deleteJob,
  startTimer,
  stopTimer,
  createEntry,
  deleteEntry,
  createQuote,
  updateQuote,
  deleteQuote,
} from '../controllers/workController.js';

const router = Router();

router.get('/', asyncHandler(getWork));

router.post('/jobs', asyncHandler(createJob));
router.patch('/jobs/:id', asyncHandler(updateJob));
router.delete('/jobs/:id', asyncHandler(deleteJob));

router.post('/timer/start', asyncHandler(startTimer));
router.post('/timer/stop', asyncHandler(stopTimer));

router.post('/entries', asyncHandler(createEntry));
router.delete('/entries/:id', asyncHandler(deleteEntry));

router.post('/quotes', asyncHandler(createQuote));
router.patch('/quotes/:id', asyncHandler(updateQuote));
router.delete('/quotes/:id', asyncHandler(deleteQuote));

export default router;
