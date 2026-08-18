import mongoose from "mongoose";

export class MongoConnection {
    static async connect(uri: string): Promise<void> {
        await mongoose.connect(uri);
    }
}
