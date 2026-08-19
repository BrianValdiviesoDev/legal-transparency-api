import { IngestInitiativesByDateRangeUseCase } from "../../../../application/initiatives/IngestInitiativesByDateRangeUseCase";
import { IngestInitiativesByDateRangeDto } from "../../../../application/initiatives/InitiativesDto";
import { IInitiativeRepository } from "../../../../domain/initiatives/IInitiativeRepository";
import { ICongressInitiativesRepository } from "../../../../domain/initiatives/ICongressInitiativesRepository";

export class InitiativesController {
    private readonly ingestByDateRangeUseCase: IngestInitiativesByDateRangeUseCase;

    constructor(
        congressRepository: ICongressInitiativesRepository,
        initiativeRepository: IInitiativeRepository
    ) {
        this.ingestByDateRangeUseCase = new IngestInitiativesByDateRangeUseCase(
            congressRepository,
            initiativeRepository
        );
    }

    async ingestByDateRange(dto: IngestInitiativesByDateRangeDto): Promise<void> {
        return this.ingestByDateRangeUseCase.execute(dto);
    }
}
