/*
Este archivo conserva su nombre admin-productos.js y funciona como el controlador de la tabla administrativa.
Se encarga de mostrar los productos, paginar los resultados, filtrar por estado o categoria y permitir ver, editar o eliminar.
Tambien conecta la persistencia con la capa central de Almacenamiento.js.
*/

document.addEventListener("DOMContentLoaded", () => {

    // buscar los elementos del panel
    const tabla = document.querySelector(".dashboard-container tbody");
    const BotonCrearProducto = document.querySelector(".btn-brand");
    const campoBusqueda = document.querySelector(
        '.dashboard-container input[type="text"]'
    );
    const selectorEstado = document.querySelector("#filtro-estado");
    const navCategorias = document.querySelector("#navCategorias");
    const indicadores = document.querySelectorAll(
        ".dashboard-container > section .badge"
    );
    const pie = document.querySelector(".dashboard-container > footer");

    if (!tabla || !campoBusqueda || !selectorEstado) {
        console.error("Faltan elementos del panel de productos.");
        return;
    }

    // rutas y configuracion de productos
    const Urlcrearproducto = "Admincrearproductos.html";
    const Productosporpagina = 8;

    let categoriaActual = "Todas";
    let estadoActual = "";
    let paginaActual = 1;

    // CONSULTAR PRODUCTOS DESDE EL BACKEND
    const cargarProductos = async () => {
        try {

            // Verificar que la API este disponible
            if (!window.AdminProductosAPI ||
                typeof window.AdminProductosAPI.obtenerProductos !== "function") {

                throw new Error(
                    "AdminProductosAPI no está disponible. Verifica que el archivo se cargue correctamente."
                );
            }

            // Consultamos los productos mediante nuestra API
            const respuesta = await window.AdminProductosAPI.obtenerProductos();

            // Validamos diferentes posibles estructuras de respuesta
            const listaProductos =
                Array.isArray(respuesta) ? respuesta :
                Array.isArray(respuesta?.productos) ? respuesta.productos :
                Array.isArray(respuesta?.data) ? respuesta.data :
                Array.isArray(respuesta?.content) ? respuesta.content :
                [];

            // Normalizamos los productos recibidos desde Java
            const productosNormalizados = listaProductos.map((producto) => {

                // Extraer categoria y subcategoria si vienen como objetos
                const subcategoriaObjeto = producto.subcategoria;

                const categoriaObjeto =
                    producto.categoria
                    ?? subcategoriaObjeto?.categoria;

                const categoria =
                    typeof categoriaObjeto === "object"
                        ? categoriaObjeto?.nombre
                            ?? categoriaObjeto?.nombreCategoria
                            ?? categoriaObjeto?.nombre_categoria
                        : categoriaObjeto;

                const subcategoria =
                    typeof subcategoriaObjeto === "object"
                        ? subcategoriaObjeto?.nombre
                            ?? subcategoriaObjeto?.nombreSubcategoria
                            ?? subcategoriaObjeto?.nombre_subcategoria
                        : subcategoriaObjeto;

                // Adaptar los nombres del backend al formato del frontend
                return {
                    ...producto,

                    // Identificador
                    id: producto.id
                        ?? producto.idProducto
                        ?? producto.id_producto,

                    // Nombre del producto
                    nombre: producto.nombre
                        ?? producto.nombreProducto
                        ?? producto.nombre_producto
                        ?? "",

                    // SKU o referencia
                    sku: producto.sku
                        ?? producto.codigoProducto
                        ?? producto.codigo_producto
                        ?? producto.referencia
                        ?? "",

                    referencia: producto.referencia
                        ?? producto.sku
                        ?? producto.codigoProducto
                        ?? "",

                    // Categoria y subcategoria
                    categoria: categoria
                        ?? producto.nombreCategoria
                        ?? "",

                    subcategoria: subcategoria
                        ?? producto.nombreSubcategoria
                        ?? "",

                    // Precio
                    precio: producto.precio
                        ?? producto.precioBase
                        ?? producto.precio_base
                        ?? 0,

                    // Precio promocional
                    preciopromocional: producto.preciopromocional
                        ?? producto.precioPromocional
                        ?? producto.precio_promocional
                        ?? 0,

                    // Stock
                    stock: producto.stock
                        ?? producto.cantidadStock
                        ?? producto.cantidad
                        ?? 0,

                    // Imagen
                    imagen: producto.imagen
                        ?? producto.urlImagen
                        ?? producto.imagenPrincipal
                        ?? producto.imagenesProducto?.[0]?.url
                        ?? producto.imagenesProducto?.[0]?.urlImagen
                        ?? producto.imagenesProducto?.[0]?.url_imagen
                        ?? producto.imagenesProducto?.[0]?.ruta
                        ?? producto.imagenesProducto?.[0]?.rutaImagen
                        ?? producto.imagenesProducto?.[0]?.nombreArchivo
                        ?? producto.imagenesProducto?.[0]?.archivo
                        ?? "",

                    // Estado
                    estado: producto.estado
                        ?? (producto.activo === true ? "Publicado" : "Borrador"),

                    // Novedad
                    novedades: producto.novedades
                        ?? producto.esNuevo
                        ?? false
                };
            });

            // El listado de productos no incluye las imágenes: para los que
            // no traen una, se consulta su imagen principal al backend.
            return await Promise.all(
                productosNormalizados.map(async (producto) => {

                    if (producto.imagen || !producto.id) {
                        return producto;
                    }

                    try {
                        const imagenes =
                            await window.AdminProductosAPI.obtenerImagenes(producto.id);

                        const lista = Array.isArray(imagenes) ? imagenes : [];

                        const principal =
                            lista.find((imagen) => imagen.esPrincipal === true)
                            || lista[0];

                        if (principal?.url) {
                            producto.imagen = principal.url;
                        }

                    } catch (errorImagen) {
                        console.warn(
                            `No se pudo cargar la imagen del producto ${producto.id}`,
                            errorImagen
                        );
                    }

                    return producto;
                })
            );

        } catch (error) {

            console.error("No se pudieron recuperar los productos:", error);

            throw error;
        }
    };

    // Inicializamos el listado vacío
    let productos = [];

    // evitar interpretar los textos como codigo html
    function escapar(texto) {
        return String(texto ?? "").replace(
            /[&<>"']/g,
            (caracter) => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[caracter]
        );
    }

    // normalizar textos para comparar sin distinguir tildes o mayusculas
    function normalizarTexto(texto) {
        return String(texto ?? "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim();
    }

    // formato de precio en pesos colombianos sin decimales
    function formatoPrecio(precio) {
        return "$ " + Number(precio || 0).toLocaleString("es-CO", {
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        });
    }

    // actualizar los contadores del panel
    function actualizarIndicadores() {
        if (indicadores.length < 4) {
            return;
        }

        indicadores[0].textContent = `${productos.length} productos`;

        indicadores[1].textContent =
            `${productos.filter((p) => p.estado === "Publicado").length} publicados`;

        indicadores[2].textContent =
            `${productos.filter((p) => p.estado === "Borrador").length} borradores`;

        indicadores[3].textContent =
            `${productos.filter((p) => Number(p.stock) <= 10).length} con stock bajo`;
    }
        // aplicar la busqueda y los filtros
    function renderizarProductos() {

        const texto = normalizarTexto(campoBusqueda.value);

        const filtrados = productos.filter((producto) => {

            const coincideTexto = [
                producto.nombre,
                producto.sku,
                producto.referencia,
                producto.categoria,
                producto.subcategoria,
                producto.descripcion
            ].some((valor) => {
                return normalizarTexto(valor).includes(texto);
            });

            // comparar la categoria seleccionada
            const filtroCat = normalizarTexto(categoriaActual);
            const prodCat = normalizarTexto(producto.categoria);
            const prodSubcat = normalizarTexto(producto.subcategoria);

            const coincideCategoria =
                filtroCat === "todas" ||
                filtroCat === "todos" ||
                filtroCat === "" ||
                prodCat === filtroCat ||
                prodCat.startsWith(filtroCat) ||
                prodCat.includes(filtroCat) ||
                prodSubcat.includes(filtroCat);

            const coincideEstado =
                !estadoActual ||
                normalizarTexto(producto.estado) === normalizarTexto(estadoActual);

            return coincideTexto && coincideCategoria && coincideEstado;
        });

        // calcular la paginacion
        const totalPaginas = Math.max(
            1,
            Math.ceil(filtrados.length / Productosporpagina)
        );

        paginaActual = Math.min(paginaActual, totalPaginas);

        const inicio = (paginaActual - 1) * Productosporpagina;
        const visibles = filtrados.slice(
            inicio,
            inicio + Productosporpagina
        );

        // mostrar los productos en la tabla
        tabla.innerHTML = visibles.map((producto) => `
            <tr>
                <td>
                    <div class="d-flex align-items-center gap-2">
                        <img
                            src="${typeof window.NormalizarUrlImagen === "function"
                ? window.NormalizarUrlImagen(producto.imagen)
                : producto.imagen || "../img/logo.png"}"
                            alt="${escapar(producto.nombre)}"
                            class="rounded"
                            style="width: 36px; height: 36px; object-fit: cover; flex-shrink: 0; border: 1px solid #EFE4F8;"
                            onerror="this.src='../img/logo.png'"
                        >
                        <div>
                            <div class="fw-bold">${escapar(producto.nombre)}</div>
                            <div class="text-muted" style="font-size: 0.75rem;">
                                ${escapar(producto.sku || producto.referencia || "SKU-" + producto.id)}
                            </div>
                        </div>
                    </div>
                </td>
                <td>
                    ${escapar(producto.categoria || "")}${producto.subcategoria &&
                producto.subcategoria !== "Sin subcategoría"
                ? " · " + escapar(producto.subcategoria)
                : ""
            }
                </td>
                <td>${formatoPrecio(producto.precio)}</td>
                <td>${Number(producto.stock) || 0}</td>
                <td>
                    <span class="badge ${producto.estado === "Publicado"
                ? "badge-published"
                : "bg-secondary"
            }">${escapar(producto.estado)}</span>
                    ${Number(producto.stock) <= 10
                ? '<span class="badge badge-stock-low">Stock bajo</span>'
                : ""
            }
                </td>
                <td class="text-end text-nowrap">
                    <button
                        class="btn btn-link btn-sm text-brand"
                        data-accion="ver"
                        data-id="${escapar(producto.id)}"
                        data-sku="${escapar(producto.sku || "")}"
                    >
                        Ver
                    </button>
                    <button
                        class="btn btn-link btn-sm text-brand"
                        data-accion="editar"
                        data-id="${escapar(producto.id)}"
                        data-sku="${escapar(producto.sku || "")}"
                    >
                        Editar
                    </button>
                    <button
                        class="btn btn-link btn-sm text-danger"
                        data-accion="eliminar"
                        data-id="${escapar(producto.id)}"
                        data-sku="${escapar(producto.sku || "")}"
                    >
                        Eliminar
                    </button>
                </td>
            </tr>
        `).join("");

        // mostrar un mensaje si no hay resultados
        if (visibles.length === 0) {
            tabla.innerHTML = `
                <tr>
                    <td colspan="6" class="text-center text-muted py-4">
                        No hay productos para mostrar.
                    </td>
                </tr>
            `;
        }

        actualizarIndicadores();

        // actualizar la informacion y los botones de paginacion
        if (pie) {
            pie.innerHTML = `
                <span class="text-muted small">
                    ${filtrados.length
                    ? `Mostrando ${inicio + 1}–${Math.min(
                        inicio + Productosporpagina,
                        filtrados.length
                    )} de ${filtrados.length} productos`
                    : "No hay productos para mostrar"
                }
                </span>
                <nav aria-label="Paginación">
                    <ul class="pagination pagination-sm m-0 gap-1">
                        <li class="page-item ${paginaActual === 1 ? "disabled" : ""}">
                            <button
                                class="page-link rounded"
                                data-pagina="${paginaActual - 1}"
                                ${paginaActual === 1 ? "disabled" : ""}
                            >
                                <i class="bi bi-chevron-left"></i>
                            </button>
                        </li>
                        <li class="page-item active">
                            <span class="page-link" style="background-color: #5B009E; border-color: #5B009E; color: #ffffff;">
                                ${paginaActual} de ${totalPaginas}
                            </span>
                        </li>
                        <li class="page-item ${paginaActual === totalPaginas ? "disabled" : ""}">
                            <button
                                class="page-link rounded"
                                data-pagina="${paginaActual + 1}"
                                ${paginaActual === totalPaginas ? "disabled" : ""}
                            >
                                <i class="bi bi-chevron-right"></i>
                            </button>
                        </li>
                    </ul>
                </nav>
            `;
        }
    }

    // redirigir al formulario de crear producto
    if (BotonCrearProducto) {
        BotonCrearProducto.addEventListener("click", () => {
            window.location.href = Urlcrearproducto;
        });
    }

    // buscar mientras escribimos
    campoBusqueda.addEventListener("input", () => {
        paginaActual = 1;
        renderizarProductos();
    });

    // filtrar por estado
    function aplicarFiltroEstado() {
        const valor = selectorEstado.value;

        estadoActual =
            valor === "1" ? "Publicado" :
                valor === "2" ? "Borrador" : "";

        paginaActual = 1;
        renderizarProductos();
    }

    selectorEstado.addEventListener("change", aplicarFiltroEstado);

    // crear los botones de categoria a partir de las categorias guardadas
    function renderizarBotonesCategoria() {
        if (!navCategorias) {
            return;
        }

        // Obtener categorías guardadas y categorías presentes en los productos del backend
        const categoriasGuardadas = typeof window.Obtenercategorias === "function"
            ? Object.keys(window.Obtenercategorias())
            : [];

        const categoriasProductos = productos
            .map((producto) => producto.categoria)
            .filter(Boolean);

        const categorias = [
            ...new Set([...categoriasGuardadas, ...categoriasProductos])
        ].sort((a, b) => a.localeCompare(b, "es"));

        // si la categoria filtrada fue eliminada, volver a mostrar todas
        const existeActual = categorias.some(
            (cat) => normalizarTexto(cat) === normalizarTexto(categoriaActual)
        );

        if (!existeActual) {
            categoriaActual = "Todas";
        }

        const botones = ["Todas", ...categorias].map((cat) => {
            const activo = normalizarTexto(cat) === normalizarTexto(categoriaActual);

            return `
                <button
                    type="button"
                    class="btn btn-sm rounded-3 px-3 nav-category-btn ${activo ? "active" : ""}"
                    data-categoria="${escapar(cat)}"
                >${escapar(cat)}</button>
            `;
        }).join("");

        navCategorias.innerHTML =
            '<span class="text-dark small fw-bold me-1">Categoría:</span>' + botones;
    }

    // filtrar por categoria
    if (navCategorias) {
        navCategorias.addEventListener("click", (evento) => {
            const boton = evento.target.closest(".nav-category-btn");

            if (!boton) {
                return;
            }

            categoriaActual = boton.dataset.categoria || "Todas";

            navCategorias
                .querySelectorAll(".nav-category-btn")
                .forEach((b) => b.classList.remove("active"));

            boton.classList.add("active");

            paginaActual = 1;
            renderizarProductos();
        });
    }

    // cuando se crean o eliminan categorias desde la ventana de gestion
    document.addEventListener("aguacate:categorias-actualizadas", () => {
        renderizarBotonesCategoria();
        renderizarProductos();
    });
        // atender las acciones de cada producto
    tabla.addEventListener("click", async (evento) => {

        const boton = evento.target.closest("button[data-accion]");

        if (!boton) {
            return;
        }

        const id = String(boton.dataset.id || "").trim();

        const sku = String(boton.dataset.sku || "")
            .trim()
            .toUpperCase();

        const producto = productos.find((p) => {
            const pid = String(p.id || "").trim();

            const psku = String(p.sku || "")
                .trim()
                .toUpperCase();

            return (
                (id && (
                    pid === id ||
                    pid.replace("PROD-", "") === id.replace("PROD-", "")
                )) ||
                (sku && psku === sku) ||
                (id && psku === id.toUpperCase())
            );
        });

        if (!producto) {
            return;
        }

        // mostrar la informacion del producto
        if (boton.dataset.accion === "ver") {

            const modal = document.querySelector("#modalVerProducto");
            const detalle = document.querySelector("#detalleProducto");
            const tituloModal = document.querySelector("#tituloModalProducto");

            if (!modal || !detalle) {
                alert("No se encontró la ventana del producto.");
                return;
            }

            if (tituloModal) {
                tituloModal.textContent = "Vista previa del catálogo";
            }

            const urlImg =
                typeof window.NormalizarUrlImagen === "function"
                    ? window.NormalizarUrlImagen(producto.imagen)
                    : producto.imagen || "../img/logo.png";

            const precioHabitual = Number(producto.precio) || 0;

            const precioPromo = Number(
                producto.preciopromocional !== undefined
                    ? producto.preciopromocional
                    : producto.precioPromocional
            ) || 0;

            const tieneDescuento =
                precioPromo > 0 && precioPromo < precioHabitual;

            const porcentaje = tieneDescuento
                ? Math.round((1 - precioPromo / precioHabitual) * 100)
                : 0;

            const insigniaHtml = tieneDescuento
                ? `<span class="insignia-producto oferta">-${porcentaje}%</span>`
                : producto.novedades
                    ? `<span class="insignia-producto nuevo">Nuevo</span>`
                    : "";

            const categoriaTexto = (
                escapar(producto.categoria || "Maquillaje") +
                (producto.subcategoria
                    ? ` · ${escapar(producto.subcategoria)}`
                    : "")
            ).toUpperCase();

            const sinStock = Number(producto.stock) <= 0;

            detalle.innerHTML = `
                <div class="text-center mb-3">
                    <p class="text-muted small mb-0">
                        Así es como verán tus clientes este producto en el catálogo:
                    </p>
                </div>
                <div class="d-flex justify-content-center">
                    <div style="width: 100%; max-width: 270px;">
                        <article class="tarjeta-producto shadow-sm">
                            <div class="contenedor-imagen-producto">
                                ${insigniaHtml}
                                <img
                                    src="${urlImg}"
                                    alt="${escapar(producto.nombre)}"
                                    class="imagen-producto"
                                    onerror="this.src='../img/logo.png'"
                                >
                            </div>
                            <div class="cuerpo-tarjeta-producto">
                                <span class="categoria-producto">${categoriaTexto}</span>
                                <h3 class="titulo-producto" title="${escapar(producto.nombre)}">
                                    ${escapar(producto.nombre || "Producto sin nombre")}
                                </h3>
                                <div class="pie-tarjeta-producto">
                                    <div class="contenedor-precio-producto">
                                        <span class="precio-actual">
                                            ${formatoPrecio(tieneDescuento ? precioPromo : precioHabitual)}
                                        </span>
                                        ${tieneDescuento
                    ? `<span class="precio-anterior">${formatoPrecio(precioHabitual)}</span>`
                    : ""}
                                    </div>
                                    <button
                                        class="boton-agregar-producto ${sinStock ? "agotado" : ""}"
                                        type="button"
                                        disabled
                                        title="Vista previa del catálogo"
                                    >
                                        ${sinStock
                    ? "<span>Agotado</span>"
                    : '<i class="bi bi-cart-plus"></i> <span>Agregar</span>'}
                                    </button>
                                </div>
                            </div>
                        </article>
                    </div>
                </div>
                <div class="mt-3 text-center">
                    <small class="badge bg-light text-dark border">
                        Referencia SKU:
                        <strong>${escapar(producto.sku || producto.referencia || "N/A")}</strong>
                        · Stock actual:
                        <strong>${Number(producto.stock) || 0}</strong>
                    </small>
                </div>
            `;

            bootstrap.Modal.getOrCreateInstance(modal).show();
            return;
        }

        // abrir el formulario para editar el producto
        if (boton.dataset.accion === "editar") {
            window.location.href =
                Urlcrearproducto +
                "?id=" +
                encodeURIComponent(producto.id) +
                "&sku=" +
                encodeURIComponent(producto.sku || "");
        }

        // confirmar antes de eliminar
        if (boton.dataset.accion === "eliminar") {

            if (!confirm(
                `¿Estás seguro de que deseas eliminar "${producto.nombre}"? Esta acción no se puede deshacer.`
            )) {
                return;
            }

            /*
            IMPORTANTE:
            La eliminación debe realizarse en el backend.
            No debemos eliminar solamente de la variable local,
            porque el producto continuaría existiendo en MySQL.
            */

            if (typeof window.AdminProductosAPI?.eliminarProducto !== "function") {

                alert(
                    "La eliminación todavía no está conectada al backend. " +
                    "El producto no fue eliminado."
                );

                return;
            }

            try {

                // Eliminar el producto desde la API
                await window.AdminProductosAPI.eliminarProducto(producto.id);

                // Consultar nuevamente los productos desde MySQL
                productos = await cargarProductos();

                paginaActual = 1;
                renderizarProductos();

                alert("Producto eliminado correctamente.");

            } catch (error) {

                console.error("Error al eliminar el producto:", error);

                alert(
                    error.message ||
                    "No se pudo eliminar el producto. Intenta nuevamente."
                );
            }
        }
    });

    // cambiar de pagina
    if (pie) {
        pie.addEventListener("click", (evento) => {

            const boton = evento.target.closest("button[data-pagina]");

            if (!boton || boton.disabled) {
                return;
            }

            paginaActual = Number(boton.dataset.pagina);
            renderizarProductos();

        });
    }

    // mostrar los filtros y la tabla al entrar
    renderizarBotonesCategoria();

    // CARGAR PRODUCTOS Y RENDERIZAR CUANDO TERMINE LA CONSULTA
    (async () => {

        try {

            // Consultar productos al backend
            productos = await cargarProductos();

            paginaActual = 1;

            // Generar los botones de categoría después de recibir los productos
            renderizarBotonesCategoria();

            // Mostrar los productos recibidos
            renderizarProductos();

        } catch (error) {

            // Mostrar un error en la tabla si falla la consulta
            tabla.innerHTML = `
                <tr>
                    <td colspan="6" class="text-center text-danger py-4">
                        No fue posible cargar los productos.
                        Verifica la conexión con el servidor.
                    </td>
                </tr>
            `;

            actualizarIndicadores();
        }

    })();

});