import { Document, Model, Schema, model } from "mongoose";
import { Initiative } from "../../../../domain/initiatives/Initiative";

export interface InitiativeModel extends Document {
    fileNumber: string;
    legislature: string;
    title: string;
    type?: string;
    author?: string;
    submissionDate?: Date;
    qualificationDate?: Date;
    detailUrl: string;
}

const initiativeSchema = new Schema<InitiativeModel>({
    fileNumber: { type: String, required: true },
    legislature: { type: String, required: true },
    title: { type: String, required: true },
    type: { type: String },
    author: { type: String },
    submissionDate: { type: Date },
    qualificationDate: { type: Date },
    detailUrl: { type: String, required: true },
});

initiativeSchema.index({ fileNumber: 1, legislature: 1 }, { unique: true });

export const InitiativeMongooseModel: Model<InitiativeModel> = model<InitiativeModel>(
    "Initiative",
    initiativeSchema,
    "initiatives"
);

export class InitiativeMapper {
    static toModel(domain: Initiative): Partial<InitiativeModel> {
        return {
            fileNumber: domain.fileNumber,
            legislature: domain.legislature,
            title: domain.title,
            type: domain.type,
            author: domain.author,
            submissionDate: domain.submissionDate,
            qualificationDate: domain.qualificationDate,
            detailUrl: domain.detailUrl,
        };
    }

    static toDomain(doc: InitiativeModel): Initiative {
        return new Initiative({
            fileNumber: doc.fileNumber,
            legislature: doc.legislature,
            title: doc.title,
            type: doc.type,
            author: doc.author,
            submissionDate: doc.submissionDate,
            qualificationDate: doc.qualificationDate,
            detailUrl: doc.detailUrl,
        });
    }
}
