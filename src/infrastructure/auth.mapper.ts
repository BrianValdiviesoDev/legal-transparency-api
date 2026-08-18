import { IAuth, Role } from "./auth.interface";

export class AuthMapper {
    public email?: string;
    public name?: string;
    public roles: Role[];
    constructor(email: string, roles: string[], name?: string) {
        this.email = email;
        this.name = name;
        this.roles = this.mapRoles(roles);
    }

    public toAuth(): IAuth {
        return {
            email: this.email,
            name: this.name,
            roles: this.roles,
        };
    }

    private mapRoles(roles: string[]): Role[] {
        return roles.map((role) => {
            switch (role.toLowerCase()) {
                case "admin":
                    return Role.ADMIN;
                case "guest":
                    return Role.GUEST;
                default:
                    throw new Error(`Unknown role: ${role}`);
            }
        });
    }
}
