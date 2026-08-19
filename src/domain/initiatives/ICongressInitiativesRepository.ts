import { Initiative } from "./Initiative";

export interface CongressInitiativesSearchFilters {
    legislature: string;
    fromDate: Date;
    toDate: Date;
}

export interface CongressInitiativesSearchPage {
    items: Initiative[];
    totalFound: number;
    page: number;
    hasNextPage: boolean;
}

export interface ICongressInitiativesRepository {
    search(
        filters: CongressInitiativesSearchFilters,
        page: number
    ): Promise<CongressInitiativesSearchPage>;
}
