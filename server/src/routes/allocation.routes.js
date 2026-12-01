import {Router} from 'express';
import { createAllocation, getAllAllocations, getAllocationById, updateAllocation, deleteAllocation } from '../controllers/allocation.controller.js';
import {verifyJWT, authorizeRoles} from '../middleware/auth.middleware.js';

const allocationRouter = Router();
allocationRouter.use(verifyJWT);
allocationRouter.use(authorizeRoles('admin', 'manager'));

allocationRouter.post("/", createAllocation);
allocationRouter.get("/", getAllAllocations);
allocationRouter.get('/:id', getAllocationById);
allocationRouter.delete('/:id', deleteAllocation);

/*
allocationRouter.put('/:id', updateAllocation);
*/

export default allocationRouter;