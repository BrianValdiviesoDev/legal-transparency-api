export interface Pagination {
  page: number;
  limit: number;
  offset: number;
  sortBy?: string;
  asc?: boolean;
}
