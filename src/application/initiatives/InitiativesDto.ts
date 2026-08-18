export interface IngestInitiativesByDateRangeDto {
    from: Date;
    to: Date;
    legislature?: string;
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

export interface IngestInitiativesByDateRangeResponseDto {
    from: string;
    to: string;
    totalFound: number;
    saved: number;
    initiatives: InitiativeResponseDto[];
}
