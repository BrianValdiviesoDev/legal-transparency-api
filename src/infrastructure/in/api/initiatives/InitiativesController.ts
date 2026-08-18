import { IngestInitiativesByDateRangeUseCase } from "../../../../application/initiatives/IngestInitiativesByDateRangeUseCase";
import { IngestInitiativesByDateRangeDto, IngestInitiativesByDateRangeResponseDto } from "../../../../application/initiatives/InitiativesDto";
import { IInitiativeRepository } from "../../../../domain/initiatives/IInitiativeRepository";
import { ICongressInitiativesRepository } from "../../../../domain/initiatives/ICongressInitiativesRepository";

export class InitiativesController {
    private readonly ingestByDateRangeUseCase: IngestInitiativesByDateRangeUseCase;

    constructor(congressRepository: ICongressInitiativesRepository, repository: IInitiativeRepository) {
        this.ingestByDateRangeUseCase = new IngestInitiativesByDateRangeUseCase(congressRepository, repository);
    }

    async ingestByDateRange(dto: IngestInitiativesByDateRangeDto): Promise<IngestInitiativesByDateRangeResponseDto> {
        return this.ingestByDateRangeUseCase.execute(dto);
    }
}
