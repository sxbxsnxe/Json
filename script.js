// Simulador de Comunicación JSON Bidireccional - Refactorizado
(function() {
    const datosSimulador = {
        datosCliente: {},
        datosServidor: {},
        almacenCache: [],
        idActivo: null
    };

    // --- Funciones auxiliares ---
    const obtenerElemento = id => document.getElementById(id);

    function registrarMensaje(elementoId, texto) {
        const elemento = obtenerElemento(elementoId);
        if (!elemento) return;
        const nuevoDiv = document.createElement('div');
        nuevoDiv.textContent = `[${new Date().toLocaleTimeString()}] ${texto}`;
        nuevoDiv.className = 'log-mensaje';
        elemento.appendChild(nuevoDiv);
        elemento.scrollTop = elemento.scrollHeight;
    }

    function agregarAccion(elementoId, texto) {
        const elemento = obtenerElemento(elementoId);
        if (!elemento) return;
        const burbuja = document.createElement('div');
        burbuja.className = 'burbuja-accion ' + (elementoId === 'clienteAcciones' ? '' : 'servidor');
        burbuja.textContent = texto;
        elemento.appendChild(burbuja);
        elemento.scrollTop = elemento.scrollHeight;
    }

    function actualizarVisualizadorJSON(elementoId, objeto) {
        const elemento = obtenerElemento(elementoId);
        if (!elemento) return;
        
        // Convertir objeto a JSON con formato
        const jsonFormateado = JSON.stringify(objeto, null, 2);
        
        // Limpiar el elemento completamente
        elemento.innerHTML = '';
        
        if (!jsonFormateado) return;
        
        // Crear un elemento <pre> para mantener el formato
        const preElement = document.createElement('pre');
        preElement.style.fontFamily = '"Fira Code", "Courier New", monospace';
        preElement.style.fontSize = '14px';
        preElement.style.margin = '0';
        preElement.style.padding = '0';
        preElement.style.whiteSpace = 'pre';
        preElement.style.lineHeight = '1.5';
        preElement.style.color = '#a3d9ff';
        
        // Aplicar resaltado de manera SEGURA - procesar línea por línea
        const lineas = jsonFormateado.split('\n');
        let htmlFinal = '';
        
        for (const linea of lineas) {
            let lineaProcesada = linea;
            
            // ESCAPAR caracteres HTML primero
            lineaProcesada = lineaProcesada
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
            
            // Aplicar colores en orden específico
            // 1. Booleanos y null
            lineaProcesada = lineaProcesada.replace(/\b(true|false|null)\b/g, 
                '<span style="color:#9b59b6; font-weight:600">$1</span>');
            
            // 2. Números (incluyendo negativos)
            lineaProcesada = lineaProcesada.replace(/(-?\d+(?:\.\d+)?)/g, 
                '<span style="color:#e74c3c">$1</span>');
            
            // 3. Claves (formato "clave":)
            lineaProcesada = lineaProcesada.replace(/"([^"]+)"\s*:/g, 
                '<span style="color:#2ecc71; font-weight:600">"$1"</span>:');
            
            // 4. Valores de string (formato: "valor")
            lineaProcesada = lineaProcesada.replace(/:\s*"([^"]*)"/g, 
                ': <span style="color:#f1c40f">"$1"</span>');
            
            // 5. Llaves y corchetes
            lineaProcesada = lineaProcesada.replace(/(\{|\}|\[|\])/g, 
                '<span style="color:#3498db; font-weight:600">$1</span>');
            
            htmlFinal += lineaProcesada + '\n';
        }
        
        preElement.innerHTML = htmlFinal;
        elemento.appendChild(preElement);
    }

    function convertirRutaArreglo(ruta) {
        if (!ruta) return [];
        return Array.isArray(ruta) ? ruta : String(ruta).split('.');
    }

    function obtenerValorRuta(objeto, ruta) {
        const claves = convertirRutaArreglo(ruta);
        return claves.reduce((acumulador, clave) => 
            (acumulador && typeof acumulador === 'object' ? acumulador[clave] : undefined), 
            objeto
        );
    }

    function establecerValorRuta(objeto, ruta, valor) {
        const claves = convertirRutaArreglo(ruta);
        if (!claves.length) return;
        let actual = objeto;
        for (let i = 0; i < claves.length - 1; i++) {
            const clave = claves[i];
            if (typeof actual[clave] !== 'object' || actual[clave] === null) {
                actual[clave] = {};
            }
            actual = actual[clave];
        }
        actual[claves[claves.length - 1]] = valor;
    }

    function renombrarClaveRuta(objeto, ruta, nuevoNombre) {
        const claves = convertirRutaArreglo(ruta);
        if (!claves.length) return objeto;
        const ultimaClave = claves.pop();
        const padre = claves.length ? obtenerValorRuta(objeto, claves) : objeto;
        
        if (!padre || typeof padre !== 'object') return objeto;
        
        const nuevoObjeto = {};
        for (const [clave, valor] of Object.entries(padre)) {
            if (clave === ultimaClave) {
                nuevoObjeto[nuevoNombre] = valor;
            } else {
                nuevoObjeto[clave] = valor;
            }
        }
        
        if (!claves.length) return nuevoObjeto;
        
        const copiaObjeto = JSON.parse(JSON.stringify(objeto));
        let actual = copiaObjeto;
        for (let i = 0; i < claves.length - 1; i++) {
            actual = actual[claves[i]];
        }
        actual[claves[claves.length - 1]] = nuevoObjeto;
        return copiaObjeto;
    }

    function aplicarRenombreCache(ruta, nuevoNombre) {
        datosSimulador.almacenCache = datosSimulador.almacenCache.map(
            item => renombrarClaveRuta(item, ruta, nuevoNombre)
        );
    }

    // --- Selectores y construcción de UI ---
    function actualizarSelectorClaves(objeto) {
        const selectorClave = obtenerElemento('selectorClave');
        const selectoresAnidados = obtenerElemento('selectoresAnidados');
        
        if (!selectorClave) return;
        
        selectorClave.innerHTML = '';
        if (selectoresAnidados) selectoresAnidados.innerHTML = '';
        
        Object.keys(objeto || {}).forEach(clave => {
            const opcion = document.createElement('option');
            opcion.value = clave;
            opcion.textContent = clave;
            selectorClave.appendChild(opcion);
        });
        
        if (selectorClave.options.length) {
            selectorClave.selectedIndex = 0;
            const primeraClave = selectorClave.value;
            const valor = objeto ? objeto[primeraClave] : undefined;
            if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
                construirSelectoresAnidados([primeraClave], objeto);
            }
        }
    }

    function construirSelectoresAnidados(rutaBase, objetoBase) {
        const contenedor = obtenerElemento('selectoresAnidados');
        if (!contenedor) return;
        
        contenedor.innerHTML = '';
        const raiz = rutaBase && rutaBase[0];
        if (!raiz) return;
        
        let rutaActual = [raiz];
        let valor = obtenerValorRuta(objetoBase, rutaActual);
        
        while (valor && typeof valor === 'object' && !Array.isArray(valor)) {
            const selector = document.createElement('select');
            selector.className = 'select-anidado';
            
            for (const clave of Object.keys(valor)) {
                const opcion = document.createElement('option');
                opcion.value = clave;
                opcion.textContent = clave;
                selector.appendChild(opcion);
            }
            
            const nivel = contenedor.querySelectorAll('select').length;
            const claveDeseada = rutaBase[nivel + 1];
            
            if (claveDeseada && Array.from(selector.options).some(o => o.value === claveDeseada)) {
                selector.value = claveDeseada;
            }
            
            selector.onchange = (evento) => {
                const selectores = Array.from(contenedor.querySelectorAll('select'));
                const indice = selectores.indexOf(evento.target);
                const claves = [obtenerElemento('selectorClave')?.value || ''];
                
                for (let i = 0; i <= indice; i++) {
                    claves.push(selectores[i].value);
                }
                
                const direccion = obtenerElemento('selectorDireccion')?.value || 'cliente-servidor';
                const base = direccion === 'cliente-servidor' ? datosSimulador.datosCliente : datosSimulador.datosServidor;
                construirSelectoresAnidados(claves, base);
            };
            
            contenedor.appendChild(selector);
            rutaActual.push(selector.value);
            valor = obtenerValorRuta(objetoBase, rutaActual);
        }
        
        // Mostrar valor en el campo de entrada
        try {
            const rutaFinal = obtenerRutaSeleccionada();
            const direccion = obtenerElemento('selectorDireccion')?.value || 'cliente-servidor';
            const base = direccion === 'cliente-servidor' ? datosSimulador.datosCliente : datosSimulador.datosServidor;
            const valorActual = obtenerValorRuta(base, rutaFinal);
            const campoNuevoValor = obtenerElemento('campoNuevoValor');
            
            if (campoNuevoValor) {
                campoNuevoValor.value = valorActual === undefined ? '' : 
                    (typeof valorActual === 'string' ? valorActual : JSON.stringify(valorActual, null, 2));
            }
        } catch (error) {
            // Ignorar errores silenciosamente
            console.debug('Error al obtener valor para campo:', error);
        }
    }

    function obtenerRutaSeleccionada() {
        const selectorClave = obtenerElemento('selectorClave');
        const contenedorSelectores = obtenerElemento('selectoresAnidados');
        const ruta = [];
        
        if (!selectorClave) return ruta;
        
        const clave = selectorClave.value;
        if (!clave) return ruta;
        
        ruta.push(clave);
        
        if (!contenedorSelectores) return ruta;
        
        const selectores = Array.from(contenedorSelectores.querySelectorAll('select'));
        for (const selector of selectores) {
            ruta.push(selector.value);
        }
        
        return ruta;
    }

    // --- Operaciones principales ---
    async function cargarDatosUsuarios() {
        limpiarConsola();
        const urlAPI = 'https://jsonplaceholder.typicode.com/users';
        
        try {
            const respuesta = await fetch(urlAPI);
            if (!respuesta.ok) throw new Error(`Error HTTP: ${respuesta.status}`);
            
            const datosUsuarios = await respuesta.json();
            datosSimulador.almacenCache = datosUsuarios.map(usuario => 
                JSON.parse(JSON.stringify(usuario))
            );
            
            datosSimulador.datosCliente = datosUsuarios[0] ? 
                JSON.parse(JSON.stringify(datosUsuarios[0])) : {};
            datosSimulador.datosServidor = {};
            
            // Configurar selector de IDs
            const selectorID = obtenerElemento('selectorUsuario');
            if (selectorID) {
                selectorID.innerHTML = '';
                datosUsuarios.forEach(usuario => {
                    const opcion = document.createElement('option');
                    opcion.value = usuario.id;
                    opcion.textContent = `Usuario ${usuario.id}: ${usuario.name}`;
                    selectorID.appendChild(opcion);
                });
                
                selectorID.onchange = () => {
                    const idSeleccionado = parseInt(selectorID.value, 10);
                    const usuarioEncontrado = datosSimulador.almacenCache.find(
                        item => item.id === idSeleccionado
                    );
                    
                    if (usuarioEncontrado) {
                        datosSimulador.datosCliente = JSON.parse(JSON.stringify(usuarioEncontrado));
                        actualizarSelectorClaves(datosSimulador.datosCliente);
                        actualizarVisualizadorJSON('visualizadorCliente', datosSimulador.datosCliente);
                    }
                };
            }
            
            actualizarSelectorClaves(datosSimulador.datosCliente);
            actualizarVisualizadorJSON('visualizadorCliente', datosSimulador.datosCliente);
            actualizarVisualizadorJSON('visualizadorServidor', datosSimulador.datosServidor);
            
            registrarMensaje('logCliente', `✓ Cargados ${datosUsuarios.length} usuarios`);
            registrarMensaje('logServidor', '✓ Servidor listo para recibir datos');
            
        } catch (error) {
            registrarMensaje('logCliente', `✗ Error al cargar datos: ${error.message}`);
        }
    }

    function sincronizarDatos() {
        try {
            datosSimulador.datosServidor = JSON.parse(JSON.stringify(datosSimulador.datosCliente));
            actualizarVisualizadorJSON('visualizadorServidor', datosSimulador.datosServidor);
            
            agregarAccion('clienteAcciones', 'Serializando datos (JSON.stringify())');
            agregarAccion('servidorAcciones', 'Datos recibidos (JSON.parse())');
            
            registrarMensaje('logCliente', 'Datos enviados al servidor ✓');
            registrarMensaje('logServidor', 'Datos recibidos del cliente ✓');
            
        } catch (error) {
            alert(`Error en sincronización: ${error.message}`);
        }
    }

    function modificarEstructuraJSON() {
        const tipoModificacion = obtenerElemento('tipoEdicion')?.value || 'valor';
        const direccion = obtenerElemento('selectorDireccion')?.value || 'cliente-servidor';
        const nuevoValorInput = obtenerElemento('campoNuevoValor')?.value || '';
        
        try {
            const ruta = obtenerRutaSeleccionada();
            if (!ruta.length) {
                alert("Selecciona un campo en 'Campo' para modificar");
                return;
            }
            
            const esCliente = direccion === 'cliente-servidor';
            
            if (tipoModificacion === 'valor') {
                let valorParseado;
                try {
                    valorParseado = JSON.parse(nuevoValorInput);
                } catch {
                    valorParseado = nuevoValorInput;
                }
                
                if (esCliente) {
                    establecerValorRuta(datosSimulador.datosCliente, ruta, valorParseado);
                } else {
                    establecerValorRuta(datosSimulador.datosServidor, ruta, valorParseado);
                }
                
            } else { // Modificar nombre de clave
                const nuevoNombreClave = nuevoValorInput.trim();
                if (!nuevoNombreClave) {
                    alert('Ingresa el nuevo nombre para la clave');
                    return;
                }
                
                if (esCliente) {
                    datosSimulador.datosCliente = renombrarClaveRuta(
                        datosSimulador.datosCliente, 
                        ruta, 
                        nuevoNombreClave
                    );
                    aplicarRenombreCache(ruta, nuevoNombreClave);
                    actualizarSelectorClaves(datosSimulador.datosCliente);
                } else {
                    datosSimulador.datosServidor = renombrarClaveRuta(
                        datosSimulador.datosServidor, 
                        ruta, 
                        nuevoNombreClave
                    );
                    aplicarRenombreCache(ruta, nuevoNombreClave);
                    actualizarSelectorClaves(datosSimulador.datosServidor);
                }
            }
            
            if (esCliente) {
                actualizarVisualizadorJSON('visualizadorCliente', datosSimulador.datosCliente);
                agregarAccion('clienteAcciones', 
                    tipoModificacion === 'valor' ? 
                    'Valor modificado' : 
                    'Clave renombrada'
                );
            } else {
                actualizarVisualizadorJSON('visualizadorServidor', datosSimulador.datosServidor);
                agregarAccion('servidorAcciones', 
                    tipoModificacion === 'valor' ? 
                    'Valor modificado' : 
                    'Clave renombrada'
                );
                
                // Sincronizar inversa
                agregarAccion('servidorAcciones', 'Enviando datos al cliente...');
                datosSimulador.datosCliente = JSON.parse(JSON.stringify(datosSimulador.datosServidor));
                actualizarVisualizadorJSON('visualizadorCliente', datosSimulador.datosCliente);
                agregarAccion('clienteAcciones', 'Datos recibidos del servidor');
            }
            
            // Limpiar campo de entrada
            const campoValor = obtenerElemento('campoNuevoValor');
            if (campoValor) campoValor.value = '';
            
        } catch (error) {
            alert(`Error al modificar JSON: ${error.message}`);
        }
    }

    function limpiarConsola() {
        const salida = obtenerElemento('salidaConsola');
        if (salida) salida.textContent = '';
    }

    // Exponer funciones globalmente
    window.sincronizarDatos = sincronizarDatos;
    window.modificarEstructuraJSON = modificarEstructuraJSON;
    window.cargarDatosUsuarios = cargarDatosUsuarios;

    // Inicialización
    document.addEventListener('DOMContentLoaded', () => {
        // Configurar eventos
        const selectorClave = obtenerElemento('selectorClave');
        if (selectorClave) {
            selectorClave.onchange = () => {
                const direccion = obtenerElemento('selectorDireccion')?.value || 'cliente-servidor';
                const base = direccion === 'cliente-servidor' ? 
                    datosSimulador.datosCliente : datosSimulador.datosServidor;
                construirSelectoresAnidados([selectorClave.value], base);
            };
        }
        
        const selectorDireccion = obtenerElemento('selectorDireccion');
        if (selectorDireccion) {
            selectorDireccion.onchange = () => {
                const direccion = selectorDireccion.value;
                if (direccion === 'cliente-servidor') {
                    actualizarSelectorClaves(datosSimulador.datosCliente);
                } else {
                    actualizarSelectorClaves(datosSimulador.datosServidor);
                }
            };
        }
        
        // Habilitar selector de usuario
        const selectorUsuario = obtenerElemento('selectorUsuario');
        if (selectorUsuario) selectorUsuario.disabled = false;
        
        // Cargar datos iniciales
        cargarDatosUsuarios();
    });
})();