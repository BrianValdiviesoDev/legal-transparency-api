import { Initiative } from "../../../domain/initiatives/Initiative";

export interface RawCongressSearchResponse {
    titulo_contenido: string;
    iniciativas_encontradas: string;
    lista_iniciativas?: Record<string, RawCongressInitiativeSearchItem>;
}

export interface RawCongressInitiativeSearchItem {
    legislatura: string;
    doc: string;
    titulo: string;
    tipo?: string;
    fecha_presentado?: string;
    fecha_calificado?: string;
    id_iniciativa: string;
    autor?: string;
}

const RESULTS_PER_PAGE = 25;

export class CongressInitiativesMapper {
    static parseTotalFound(raw: RawCongressSearchResponse): number {
        return Number.parseInt(raw.iniciativas_encontradas, 10) || 0;
    }

    static toSortedRawItems(raw: RawCongressSearchResponse): RawCongressInitiativeSearchItem[] {
        return Object.values(raw.lista_iniciativas ?? {}).sort(
            (a, b) => Number.parseInt(a.doc, 10) - Number.parseInt(b.doc, 10)
        );
    }

    static toDomain(raw: RawCongressInitiativeSearchItem): Initiative {
        return new Initiative({
            fileNumber: raw.id_iniciativa,
            legislature: raw.legislatura,
            title: raw.titulo,
            type: raw.tipo,
            author: raw.autor,
            submissionDate: raw.fecha_presentado ? CongressInitiativesMapper.parseSpanishDate(raw.fecha_presentado) : undefined,
            qualificationDate: raw.fecha_calificado
                ? CongressInitiativesMapper.parseSpanishDate(raw.fecha_calificado)
                : undefined,
            detailUrl: CongressInitiativesMapper.buildDetailUrl(raw.legislatura, raw.id_iniciativa),
        });
    }

    static buildDetailUrl(legislature: string, idIniciativa: string): string {
        const params = new URLSearchParams({
            p_p_id: "iniciativas",
            p_p_lifecycle: "0",
            p_p_state: "normal",
            p_p_mode: "view",
            _iniciativas_mode: "mostrarDetalle",
            _iniciativas_legislatura: legislature,
            _iniciativas_id: idIniciativa,
        });
        return `https://www.congreso.es/es/busqueda-de-iniciativas?${params.toString()}`;
    }

    static hasNextPage(totalFound: number, page: number): boolean {
        return page * RESULTS_PER_PAGE < totalFound;
    }

    private static parseSpanishDate(value: string): Date {
        const [day, month, year] = value.split("/").map(Number);
        return new Date(Date.UTC(year, month - 1, day));
    }
}
