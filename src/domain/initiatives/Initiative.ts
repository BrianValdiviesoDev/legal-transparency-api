import { ValidationError } from "../../shared/errors/errorFactory";

export interface InitiativeProps {
    fileNumber: string;
    legislature: string;
    title: string;
    type?: string;
    author?: string;
    submissionDate?: Date;
    qualificationDate?: Date;
    detailUrl: string;
}

export class Initiative {
    public readonly fileNumber: string;
    public readonly legislature: string;
    public readonly title: string;
    public readonly type?: string;
    public readonly author?: string;
    public readonly submissionDate?: Date;
    public readonly qualificationDate?: Date;
    public readonly detailUrl: string;

    constructor(props: InitiativeProps) {
        if (!props.fileNumber) throw new ValidationError("Initiative requires a fileNumber");
        if (!props.title) throw new ValidationError("Initiative requires a title");
        if (!props.detailUrl) throw new ValidationError("Initiative requires a detailUrl");

        this.fileNumber = props.fileNumber;
        this.legislature = props.legislature;
        this.title = props.title;
        this.type = props.type;
        this.author = props.author;
        this.submissionDate = props.submissionDate;
        this.qualificationDate = props.qualificationDate;
        this.detailUrl = props.detailUrl;
    }
}
