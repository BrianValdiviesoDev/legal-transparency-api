import { Browser, BrowserContext, chromium, Page } from "playwright";
import {
    CongressInitiativesSearchFilters,
    CongressInitiativesSearchPage,
    ICongressInitiativesRepository,
} from "../../../domain/initiatives/ICongressInitiativesRepository";
import { logger } from "../../framework/winston";
import { CongressInitiativesMapper, RawCongressSearchResponse } from "./CongressInitiativesMapper";

const SEARCH_PAGE_URL =
    "https://www.congreso.es/es/busqueda-de-iniciativas?p_p_id=iniciativas&_iniciativas_statusOpenData=true";
const SEARCH_RESOURCE_URL =
    "https://www.congreso.es/es/busqueda-de-iniciativas?p_p_id=iniciativas&p_p_lifecycle=2&p_p_state=normal&p_p_mode=view&p_p_resource_id=filtrarListado&p_p_cacheability=cacheLevelPage&_iniciativas_statusOpenData=true";

export class CongressInitiativesRepository implements ICongressInitiativesRepository {
    private browser: Browser | undefined;
    private context: BrowserContext | undefined;
    private page: Page | undefined;

    async search(
        filters: CongressInitiativesSearchFilters,
        page: number
    ): Promise<CongressInitiativesSearchPage> {
        const browserPage = await this.getSessionPage();

        const raw = await browserPage.evaluate(
            async ({ url, formEntries }) => {
                const body = new URLSearchParams(formEntries);
                const response = await fetch(url, {
                    method: "POST",
                    headers: {
                        accept: "application/json, text/javascript, */*; q=0.01",
                        "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
                        "x-requested-with": "XMLHttpRequest",
                    },
                    body: body.toString(),
                });
                if (!response.ok) {
                    throw new Error(`Congress search request failed: ${response.status}`);
                }
                const json = await response.json();
                return json as RawCongressSearchResponse;
            },
            { url: SEARCH_RESOURCE_URL, formEntries: this.buildFormEntries(filters, page) }
        );

        const totalFound = CongressInitiativesMapper.parseTotalFound(raw);
        const items = CongressInitiativesMapper.toSortedRawItems(raw).map(
            CongressInitiativesMapper.toDomain
        );

        logger.info(`Congress search page ${page}: ${items.length} items (${totalFound} total)`);

        return {
            items,
            totalFound,
            page,
            hasNextPage: CongressInitiativesMapper.hasNextPage(totalFound, page),
        };
    }

    async close(): Promise<void> {
        await this.browser?.close();
        this.browser = undefined;
        this.context = undefined;
        this.page = undefined;
    }

    private async getSessionPage(): Promise<Page> {
        if (this.page) return this.page;

        this.browser = await chromium.launch();
        this.context = await this.browser.newContext();
        this.page = await this.context.newPage();
        await this.page.goto(SEARCH_PAGE_URL, { waitUntil: "networkidle", timeout: 30_000 });

        return this.page;
    }

    private buildFormEntries(
        filters: CongressInitiativesSearchFilters,
        page: number
    ): Record<string, string> {
        return {
            _iniciativas_legislatura: filters.legislature,
            _iniciativas_titulo: "",
            _iniciativas_texto: "",
            _iniciativas_autor: "",
            _iniciativas_competencias: "",
            _iniciativas_tipo: "",
            _iniciativas_tramitacion: "",
            _iniciativas_expedientes: "",
            _iniciativas_hasta: "",
            _iniciativas_tipo_tramitacion: "",
            _iniciativas_comision_competente: "",
            _iniciativas_fase: "",
            _iniciativas_organo: "",
            _iniciativas_fechaDe: "0",
            _iniciativas_fechaDesde: this.toSpanishDate(filters.fromDate),
            _iniciativas_fechaHasta: this.toSpanishDate(filters.toDate),
            _iniciativas_materias: "",
            _iniciativas_iniciativas_relacionadas: "",
            _iniciativas_iniciativas_origen: "",
            _iniciativas_iscc: "",
            _iniciativas_paginaActual: String(page),
        };
    }

    private toSpanishDate(date: Date): string {
        const day = String(date.getUTCDate()).padStart(2, "0");
        const month = String(date.getUTCMonth() + 1).padStart(2, "0");
        return `${day}/${month}/${date.getUTCFullYear()}`;
    }
}
