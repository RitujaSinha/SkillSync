import {Router} from 'express';
import { createAllocation, getAllAllocations, getAllocationById, updateAllocation, deleteAllocation } from '../controllers/allocation.controller.js';

const allocationRouter = Router();

allocationRouter.post('/', createAllocation);
/*
allocationRouter.get('/', getAllAllocations);
allocationRouter.get('/:id', getAllocationById);
allocationRouter.put('/:id', updateAllocation);
allocationRouter.delete('/:id', deleteAllocation);
*/

export default allocationRouter;