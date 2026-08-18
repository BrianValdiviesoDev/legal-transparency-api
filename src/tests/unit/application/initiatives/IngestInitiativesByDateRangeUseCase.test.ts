import { IngestInitiativesByDateRangeUseCase } from "../../../../application/initiatives/IngestInitiativesByDateRangeUseCase";
import { Initiative } from "../../../../domain/initiatives/Initiative";
import { IInitiativeRepository } from "../../../../domain/initiatives/IInitiativeRepository";
import {
    CongressInitiativesSearchPage,
    ICongressInitiativesRepository,
} from "../../../../domain/initiatives/ICongressInitiativesRepository";

const makeInitiative = (fileNumber: string, type?: string): Initiative =>
    new Initiative({
        fileNumber,
        legislature: "XV",
        title: `Iniciativa ${fileNumber}`,
        type,
        detailUrl: `https://www.congreso.es/detalle/${fileNumber}`,
    });

describe("IngestInitiativesByDateRangeUseCase", () => {
    const buildUseCase = (pages: CongressInitiativesSearchPage[]) => {
        const search = jest.fn().mockImplementation((_filters, page: number) => Promise.resolve(pages[page - 1]));
        const congressRepository: ICongressInitiativesRepository = { search };
        const repository: IInitiativeRepository = { saveMany: jest.fn().mockResolvedValue(undefined) };
        return { useCase: new IngestInitiativesByDateRangeUseCase(congressRepository, repository), repository, search };
    };

    it("walks every page, fills missing types and persists the full result", async () => {
        const pages: CongressInitiativesSearchPage[] = [
            { items: [makeInitiative("1", "Pregunta"), makeInitiative("2")], totalFound: 3, page: 1, hasNextPage: true },
            { items: [makeInitiative("3")], totalFound: 3, page: 2, hasNextPage: false },
        ];
        const { useCase, repository, search } = buildUseCase(pages);

        const result = await useCase.execute({ from: new Date("2023-08-01"), to: new Date("2023-08-31") });

        expect(search).toHaveBeenCalledTimes(2);
        expect(result.totalFound).toBe(3);
        expect(result.saved).toBe(3);
        expect(result.initiatives.map((i) => i.type)).toEqual(["Pregunta", "Pregunta", "Pregunta"]);
        expect(repository.saveMany).toHaveBeenCalledWith(
            expect.arrayContaining([expect.objectContaining({ fileNumber: "3", type: "Pregunta" })])
        );
    });

    it("rejects a range where `from` is after `to`", async () => {
        const { useCase } = buildUseCase([]);

        await expect(useCase.execute({ from: new Date("2023-09-01"), to: new Date("2023-08-01") })).rejects.toThrow(
            "`from` must not be after `to`"
        );
    });
});
