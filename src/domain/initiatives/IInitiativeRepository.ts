import { Initiative } from "./Initiative";

export interface IInitiativeRepository {
    save(initiative: Initiative): Promise<void>;
}
