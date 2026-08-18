export interface PaginatedResult<T> {
  data: T[];
  page: number;
  limit: number;
  offset: number;
  sortBy?: string;
  asc?: boolean;
}
