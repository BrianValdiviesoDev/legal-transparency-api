import { Initiative } from "../../domain/initiatives/Initiative";
import { InitiativeResponseDto } from "./InitiativesDto";

export class InitiativesMapper {
    static toResponseDto(initiative: Initiative): InitiativeResponseDto {
        return {
            fileNumber: initiative.fileNumber,
            legislature: initiative.legislature,
            title: initiative.title,
            type: initiative.type,
            author: initiative.author,
            submissionDate: initiative.submissionDate?.toISOString(),
            qualificationDate: initiative.qualificationDate?.toISOString(),
            detailUrl: initiative.detailUrl,
        };
    }
}
