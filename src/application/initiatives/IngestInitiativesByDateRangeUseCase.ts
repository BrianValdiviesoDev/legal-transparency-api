import { ValidationError } from "../../shared/errors/errorFactory";
import { Initiative } from "../../domain/initiatives/Initiative";
import { IInitiativeRepository } from "../../domain/initiatives/IInitiativeRepository";
import { ICongressInitiativesRepository } from "../../domain/initiatives/ICongressInitiativesRepository";
import { IngestInitiativesByDateRangeDto, IngestInitiativesByDateRangeResponseDto } from "./InitiativesDto";
import { InitiativesMapper } from "./InitiativesMapper";

const DEFAULT_LEGISLATURE = "15";

export class IngestInitiativesByDateRangeUseCase {
    constructor(
        private readonly congressRepository: ICongressInitiativesRepository,
        private readonly repository: IInitiativeRepository
    ) {}

    async execute(dto: IngestInitiativesByDateRangeDto): Promise<IngestInitiativesByDateRangeResponseDto> {
        if (Number.isNaN(dto.from.getTime()) || Number.isNaN(dto.to.getTime())) {
            throw new ValidationError("`from` and `to` must be valid dates");
        }
        if (dto.from > dto.to) {
            throw new ValidationError("`from` must not be after `to`");
        }

        const filters = {
            legislature: dto.legislature ?? DEFAULT_LEGISLATURE,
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

        const filled = this.fillMissingTypes(items);
        await this.repository.saveMany(filled);

        return {
            from: dto.from.toISOString(),
            to: dto.to.toISOString(),
            totalFound,
            saved: filled.length,
            initiatives: filled.map(InitiativesMapper.toResponseDto),
        };
    }

    private fillMissingTypes(items: Initiative[]): Initiative[] {
        let lastKnownType: string | undefined;
        return items.map((item) => {
            const type = item.type ?? lastKnownType;
            lastKnownType = type;
            return new Initiative({ ...item, type });
        });
    }
}
