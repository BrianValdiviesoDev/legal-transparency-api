import { ValidationError } from "../../shared/errors/errorFactory";
import { Initiative } from "../../domain/initiatives/Initiative";
import { IInitiativeRepository } from "../../domain/initiatives/IInitiativeRepository";
import { ICongressInitiativesRepository } from "../../domain/initiatives/ICongressInitiativesRepository";
import { IngestInitiativesByDateRangeDto } from "./InitiativesDto";
import { InitiativesMapper } from "./InitiativesMapper";
import { logger } from "@infrastructure/framework/winston";

export class IngestInitiativesByDateRangeUseCase {
    constructor(
        private readonly congressRepository: ICongressInitiativesRepository,
        private readonly initiativeRepository: IInitiativeRepository
    ) {}

    async execute(dto: IngestInitiativesByDateRangeDto): Promise<void> {
        if (Number.isNaN(dto.from.getTime()) || Number.isNaN(dto.to.getTime())) {
            throw new ValidationError("`from` and `to` must be valid dates");
        }
        if (dto.from > dto.to) {
            throw new ValidationError("`from` must not be after `to`");
        }

        const filters = {
            legislature: dto.legislature,
            fromDate: dto.from,
            toDate: dto.to,
        };

        const items: Initiative[] = [];
        let totalFound = 0;
        let page = 1;
        let hasNextPage = true;

        while (hasNextPage) {
            const result = await this.congressRepository.search(filters, page);
            items.push(...result.items);
            totalFound = result.totalFound;
            hasNextPage = result.hasNextPage;
            page += 1;
        }

        await this.initiativeRepository.saveMany(items);

        logger.info(
            `Ingested ${items.length} initiatives from ${dto.from.toISOString()} to ${dto.to.toISOString()}. Total found: ${totalFound}.`
        );
    }
}
