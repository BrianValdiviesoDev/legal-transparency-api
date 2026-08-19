export interface InitiativeProps {}

export class Initiative {
    public readonly fileNumber: string;
    public readonly legislature: string;
    public readonly title: string;
    public readonly type?: string;
    public readonly author?: string;
    public readonly submissionDate?: Date;
    public readonly qualificationDate?: Date;
    public readonly detailUrl: string;

    constructor(
        fileNumber: string,
        legislature: string,
        detailUrl: string,
        title: string,
        type?: string,
        author?: string,
        submissionDate?: Date,
        qualificationDate?: Date
    ) {
        this.fileNumber = fileNumber;
        this.legislature = legislature;
        this.title = title;
        this.type = type;
        this.author = author;
        this.submissionDate = submissionDate;
        this.qualificationDate = qualificationDate;
        this.detailUrl = detailUrl;
    }
}
