export interface IAuth {
    email?: string;
    roles: Role[];
    name?: string;
}

export enum Role {
    ADMIN = "Admin",
    GUEST = "Guest",
}
