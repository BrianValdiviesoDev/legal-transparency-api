import { Initiative } from "./Initiative";

export interface IInitiativeRepository {
    saveMany(initiatives: Initiative[]): Promise<void>;
}
