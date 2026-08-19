export interface IngestInitiativesByDateRangeDto {
    from: Date;
    to: Date;
    legislature: string;
}

export interface InitiativeResponseDto {
    fileNumber: string;
    legislature: string;
    title: string;
    type?: string;
    author?: string;
    submissionDate?: string;
    qualificationDate?: string;
    detailUrl: string;
}
