const start = async () => {
    try {
        process.loadEnvFile();
    } catch (e) {
        console.warn(".env not found", e);
    }

    const { default: server } = await import("./infrastructure/framework/server");
    const app = await server();
    const PORT = process.env.PORT || 3000;
    app.listen(PORT, () => {
        console.log(`Servidor escuchando en el puerto ${PORT}`);
    });
};

start();
