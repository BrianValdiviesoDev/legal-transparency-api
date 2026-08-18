import { AnyBulkWriteOperation } from "mongoose";
import { Initiative } from "../../../../domain/initiatives/Initiative";
import { IInitiativeRepository } from "../../../../domain/initiatives/IInitiativeRepository";
import { InitiativeMapper, InitiativeModel, InitiativeMongooseModel } from "./InitiativeMapper";

export class InitiativeMongoAdapter implements IInitiativeRepository {
    async saveMany(initiatives: Initiative[]): Promise<void> {
        if (initiatives.length === 0) return;

        const operations: AnyBulkWriteOperation<InitiativeModel>[] = initiatives.map((initiative) => ({
            updateOne: {
                filter: { fileNumber: initiative.fileNumber, legislature: initiative.legislature },
                update: { $set: InitiativeMapper.toModel(initiative) },
                upsert: true,
            },
        }));

        await InitiativeMongooseModel.bulkWrite(operations);
    }
}
