import React, { useState, useEffect, useCallback } from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity, StatusBar, 
  ActivityIndicator, Alert, TextInput, ScrollView, Switch, Image, FlatList, Platform
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { getAuth } from 'firebase/auth';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';

const SERVIDOR_XEON_URL = 'http://68.168.218.147:4010';

// --- COMPONENTE DESPLEGABLE SUPERPUESTO (Z-INDEX Y ABSOLUTE) ---
const CustomDropdown = ({ selectedValue, onValueChange, options, placeholder, zIndexBase = 10 }) => {
  const [isOpen, setIsOpen] = useState(false);
  const selectedOption = options.find(opt => opt.value === selectedValue);

  return (
    <View style={[{ position: 'relative', zIndex: isOpen ? zIndexBase + 100 : zIndexBase }]}>
      <TouchableOpacity 
        style={[styles.customDropdownButton, isOpen && styles.customDropdownButtonActive]} 
        onPress={() => setIsOpen(!isOpen)}
        activeOpacity={0.9}
      >
        <Text style={{ color: selectedOption ? '#334155' : '#94a3b8', fontSize: 14, fontWeight: 'bold' }} numberOfLines={1}>
          {selectedOption ? selectedOption.label : placeholder}
        </Text>
        <MaterialIcons name={isOpen ? "keyboard-arrow-up" : "keyboard-arrow-down"} size={22} color="#64748b" />
      </TouchableOpacity>
      
      {isOpen && (
        <View style={styles.customDropdownListAbsolute}>
          <ScrollView nestedScrollEnabled={true} style={{ maxHeight: 150 }}>
            {options.map((opt, index) => (
              <TouchableOpacity 
                key={index}
                style={styles.customDropdownItem}
                onPress={() => {
                  onValueChange(opt.value);
                  setIsOpen(false);
                }}
              >
                <Text style={[
                  styles.customDropdownItemText,
                  selectedValue === opt.value && { color: '#1d4ed8', fontWeight: 'bold' }
                ]}>
                  {opt.label}
                </Text>
                {selectedValue === opt.value && (
                  <MaterialIcons name="check" size={18} color="#1d4ed8" />
                )}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
};

export default function Configuracion({ onBack }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [companyId, setCompanyId] = useState(null);

  // ESTADOS: Identidad de Tienda
  const [storeName, setStoreName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [logoUrl, setLogoUrl] = useState(null);
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);

  // ESTADOS: Moneda y Tasa
  const [currencyCode, setCurrencyCode] = useState('BS');
  const [exchangeRateMethod, setExchangeRateMethod] = useState('RateDB');
  const [manualRate, setManualRate] = useState('');

  // ESTADOS: Vitrina Digital
  const [productos, setProductos] = useState([]);
  const [filteredProductos, setFilteredProductos] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [vitrinaConfig, setVitrinaConfig] = useState({});

  useEffect(() => {
    cargarDatosServidor();
  }, []);

  const cargarDatosServidor = async () => {
    setLoading(true);
    try {
      const auth = getAuth();
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('No hay sesión activa.');

      const idTokenResult = await currentUser.getIdTokenResult(true);
      const idEmpresa = idTokenResult.claims.companyId;
      if (!idEmpresa) throw new Error('Empresa no asignada.');
      setCompanyId(idEmpresa);

      const headersOpts = { 
        'Accept': 'application/json', 
        'Content-Type': 'application/json' 
      };

      // 1. Descargamos el inventario para la tabla de la vitrina
      const resProd = await fetch(`${SERVIDOR_XEON_URL}/api/maestro/inventario/${idEmpresa}`, { headers: headersOpts });
      let invData = [];
      if (resProd.ok) {
        const fullProd = await resProd.json();
        // Filtramos para obviar los eliminados (-1)
        invData = fullProd.filter(p => {
          let status = p.status !== undefined ? p.status : 1;
          try { if (p.datos_json) status = JSON.parse(p.datos_json).status ?? status; } catch(e){}
          return status !== -1;
        });
        setProductos(invData);
        setFilteredProductos(invData);
      }

      // 2. Descargamos configuraciones existentes (Identidad y Vitrina)
      const resConfig = await fetch(`${SERVIDOR_XEON_URL}/api/maestro/configuracion_tienda/${idEmpresa}`, { headers: headersOpts });
      if (resConfig.ok) {
        const configData = await resConfig.json();
        
        // Normalización defensiva de la respuesta de la base de datos
        let listaConfig = [];
        if (Array.isArray(configData)) {
          listaConfig = configData;
        } else if (configData && Array.isArray(configData.data)) {
          listaConfig = configData.data;
        } else if (configData) {
          listaConfig = [configData];
        }
        
        // Función auxiliar para transformar el payload si viene como texto (string) desde la base de datos
        const parsePayloadSafely = (item) => {
          if (!item || !item.payload) return {};
          if (typeof item.payload === 'string') {
            try { 
              return JSON.parse(item.payload); 
            } catch (e) { 
              return {}; 
            }
          }
          return item.payload; // Si ya es un objeto, lo devuelve intacto
        };

        const configTiendaItem = listaConfig.find(c => c.tipo_configuracion === 'config_tienda_online');
        const configVitrinaItem = listaConfig.find(c => c.tipo_configuracion === 'config_vitrina_digital');

        // Extraemos y convertimos la información de forma segura
        const tiendaConf = parsePayloadSafely(configTiendaItem);
        const vitrinaConf = parsePayloadSafely(configVitrinaItem);

        // Mandato explícito de rellenado para cada uno de los campos del formulario
        setStoreName(tiendaConf.storeName || '');
        setWhatsapp(tiendaConf.whatsappNumber || '');
        setLogoUrl(tiendaConf.logoUrl || null);
        setDeliveryEnabled(tiendaConf.deliveryEnabled ?? false);
        setCurrencyCode(tiendaConf.currencyCode || 'BS');
        setExchangeRateMethod(tiendaConf.exchangeRateMethod || 'RateDB');
        setManualRate(tiendaConf.manualExchangeRate !== undefined && tiendaConf.manualExchangeRate !== null ? tiendaConf.manualExchangeRate.toString() : '');

        // Rellenado de la configuración de la vitrina digital
        setVitrinaConfig(vitrinaConf);
      }

    } catch (error) {
      Alert.alert('Aviso', 'Error cargando datos: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (text) => {
    setSearchQuery(text);
    if (!text.trim()) {
      setFilteredProductos(productos);
      return;
    }
    const q = text.toLowerCase();
    const filtered = productos.filter(p => {
      let n = p.nombre || '';
      try { if (p.datos_json) n = JSON.parse(p.datos_json).nombre || n; } catch(e){}
      return n.toLowerCase().includes(q);
    });
    setFilteredProductos(filtered);
  };

  const handleSeleccionarLogo = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      base64: true
    });

    if (!result.canceled && result.assets[0].base64) {
      const b64 = `data:image/jpeg;base64,${result.assets[0].base64}`;
      // Límite de seguridad para evitar payloads gigantes (Aprox ~2MB de Base64)
      if (b64.length > 2000000) {
        Alert.alert("Imagen muy pesada", "Por favor elige una imagen de menor tamaño.");
        return;
      }
      setLogoUrl(b64);
    }
  };

  const handleCopyUrl = async () => {
    if (!companyId) return;
    const url = `https://tienda.nexusposgobal.com/?company=${companyId}`;
    await Clipboard.setStringAsync(url);
    Alert.alert("Éxito", "URL de la tienda copiada al portapapeles.");
  };

  const updateVitrinaItem = (idUnico, key, value) => {
    setVitrinaConfig(prev => ({
      ...prev,
      [idUnico]: {
        ...(prev[idUnico] || { visible: true, tag: '', offerPrice: '', referencePrice: '' }),
        [key]: value
      }
    }));
  };

  const guardarConfiguracionNube = async () => {
    setSaving(true);
    try {
      const payloadIdentidad = {
        companyId,
        tipo_configuracion: 'config_tienda_online',
        payload: {
          storeName,
          whatsappNumber: whatsapp,
          logoUrl,
          deliveryEnabled,
          currencyCode,
          exchangeRateMethod,
          manualExchangeRate: parseFloat(manualRate) || 0,
          ultimoCambio: new Date().toISOString()
        }
      };

      const payloadVitrina = {
        companyId,
        tipo_configuracion: 'config_vitrina_digital',
        payload: vitrinaConfig
      };

      const headersOpts = { 'Content-Type': 'application/json' };

      // Promesas simultáneas al VPS
      const [res1, res2] = await Promise.all([
        fetch(`${SERVIDOR_XEON_URL}/api/maestro/configuracion_tienda/sincronizar`, {
          method: 'POST', headers: headersOpts, body: JSON.stringify(payloadIdentidad)
        }),
        fetch(`${SERVIDOR_XEON_URL}/api/maestro/configuracion_tienda/sincronizar`, {
          method: 'POST', headers: headersOpts, body: JSON.stringify(payloadVitrina)
        })
      ]);

      if (!res1.ok || !res2.ok) throw new Error("El servidor rechazó los datos.");

      Alert.alert("Guardado Exitoso", "Toda la configuración se actualizó correctamente en la nube.");
    } catch (error) {
      Alert.alert("Error al Guardar", error.message);
    } finally {
      setSaving(false);
    }
  };

  const renderVitrinaItem = useCallback(({ item, index }) => {
    // Agregamos index como respaldo para evitar que falle el .toString() si los IDs vienen nulos o con otra nomenclatura
    const idUnico = (item.producto_ID || item.id || item._id || index).toString();
    let n = item.nombre || 'Sin nombre';
    let p = item.precio || 0;
    try {
      if (item.datos_json) {
        const d = JSON.parse(item.datos_json);
        n = d.nombre || n;
        p = d.precio_venta || p;
      }
    } catch(e){}

    // Control preventivo para evitar que un NaN rompa el método .toFixed(2) en el placeholder
    const precioFormateado = isNaN(parseFloat(p)) ? "0.00" : parseFloat(p).toFixed(2);

    const conf = vitrinaConfig[idUnico] || { visible: true, tag: '', offerPrice: '', referencePrice: '' };
    const tagsOpciones = ['Ninguna', 'Oferta', 'Nuevo', 'Excedente', 'Remate'];

    return (
      <View style={styles.vitrinaCard}>
        <View style={styles.vitrinaHeader}>
          <Text style={styles.vitrinaName} numberOfLines={2}>{n}</Text>
          <View style={styles.switchBox}>
            <Text style={styles.vitrinaLabelSmall}>{conf.visible ? 'Visible' : 'Oculto'}</Text>
            <Switch 
              value={conf.visible} 
              onValueChange={(val) => updateVitrinaItem(idUnico, 'visible', val)}
              trackColor={{ false: "#cbd5e1", true: "#bfdbfe" }}
              thumbColor={conf.visible ? "#2563eb" : "#f1f5f9"}
            />
          </View>
        </View>

        <Text style={[styles.vitrinaLabelSmall, { marginBottom: 6 }]}>Etiqueta Especial:</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          {tagsOpciones.map((tagOp) => {
            const isSelected = (conf.tag === tagOp) || (conf.tag === '' && tagOp === 'Ninguna');
            return (
              <TouchableOpacity 
                key={tagOp} 
                style={[styles.chipTag, isSelected && styles.chipTagActive]}
                onPress={() => updateVitrinaItem(idUnico, 'tag', tagOp === 'Ninguna' ? '' : tagOp)}
              >
                <Text style={[styles.chipTagText, isSelected && { color: '#fff' }]}>{tagOp}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.row}>
          <View style={{flex: 1}}>
            <Text style={styles.vitrinaLabelSmall}>Precio Oferta (Real)</Text>
            <TextInput 
              style={styles.vitrinaInput} 
              placeholder={precioFormateado}
              value={conf.offerPrice ? conf.offerPrice.toString() : ''}
              onChangeText={(val) => updateVitrinaItem(idUnico, 'offerPrice', val)}
              keyboardType="numeric"
            />
          </View>
          <View style={{flex: 1}}>
            <Text style={styles.vitrinaLabelSmall}>Precio Referencia</Text>
            <TextInput 
              style={styles.vitrinaInput} 
              placeholder="Tachado"
              value={conf.referencePrice ? conf.referencePrice.toString() : ''}
              onChangeText={(val) => updateVitrinaItem(idUnico, 'referencePrice', val)}
              keyboardType="numeric"
            />
          </View>
        </View>
      </View>
    );
  }, [vitrinaConfig]);

  // Contenido estático superior que pasaremos como ListHeaderComponent para hacer Scroll completo
  const headerContent = (
    <View style={{ zIndex: 10 }}>
      {/* TARJETA 1: IDENTIDAD */}
      <View style={[styles.card, { borderColor: '#bfdbfe', borderWidth: 1 }]}>
        <View style={styles.cardHeaderTitle}>
          <MaterialIcons name="store" size={20} color="#2563eb" />
          <Text style={styles.cardTitle}>Ajustes de Identidad</Text>
        </View>
        
        <Text style={styles.label}>Nombre de la Tienda:</Text>
        <TextInput 
          style={styles.input} 
          placeholder="Ej: Inversiones Nexus C.A." 
          value={storeName} 
          onChangeText={setStoreName} 
        />

        <Text style={styles.label}>Número de WhatsApp (Ej: 584120000000):</Text>
        <TextInput 
          style={styles.input} 
          placeholder="584121234567" 
          value={whatsapp} 
          onChangeText={setWhatsapp} 
          keyboardType="numeric" 
        />

        <Text style={styles.label}>Logo de la Empresa:</Text>
        <View style={styles.logoRow}>
          <TouchableOpacity style={styles.btnLogo} onPress={handleSeleccionarLogo}>
            <MaterialIcons name="photo-library" size={20} color="#475569" style={{ marginRight: 8 }} />
            <Text style={{ color: '#475569', fontWeight: 'bold' }}>Elegir Imagen</Text>
          </TouchableOpacity>
          {logoUrl ? (
            <Image source={{ uri: logoUrl }} style={styles.logoPreview} />
          ) : (
            <View style={[styles.logoPreview, { backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center' }]}>
              <MaterialIcons name="image" size={24} color="#cbd5e1" />
            </View>
          )}
        </View>

        <View style={styles.switchRow}>
          <Text style={[styles.label, { marginBottom: 0 }]}>Habilitar Opción de Delivery</Text>
          <Switch 
            value={deliveryEnabled} 
            onValueChange={setDeliveryEnabled} 
            trackColor={{ false: "#cbd5e1", true: "#bfdbfe" }}
            thumbColor={deliveryEnabled ? "#2563eb" : "#f1f5f9"}
          />
        </View>
      </View>

      {/* TARJETA 2: CONFIGURACIÓN DE MONEDA */}
      <View style={[styles.card, { borderColor: '#bbf7d0', borderWidth: 1, zIndex: 50 }]}>
        <View style={styles.cardHeaderTitle}>
          <MaterialIcons name="attach-money" size={20} color="#16a34a" />
          <Text style={[styles.cardTitle, { color: '#16a34a' }]}>Configuración de Moneda</Text>
        </View>

        {/* CONTENEDOR FLEX ROW PARA TEXTO Y MENÚ SUPERPUESTO */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 60, marginBottom: 15 }}>
          <Text style={[styles.label, { marginBottom: 0, flex: 1 }]}>Moneda de la Tienda:</Text>
          <View style={{ width: 160 }}>
            <CustomDropdown
              zIndexBase={60}
              placeholder="Seleccionar..."
              selectedValue={currencyCode}
              onValueChange={setCurrencyCode}
              options={[
                { label: 'Bolívares (BS)', value: 'BS' },
                { label: 'Dólares (USD)', value: 'USD' }
              ]}
            />
          </View>
        </View>

        <View style={styles.divider} />

        <Text style={[styles.label, { marginBottom: 10 }]}>Origen de la Tasa de Cambio:</Text>
        <CustomDropdown
          zIndexBase={40}
          placeholder="Seleccionar..."
          selectedValue={exchangeRateMethod}
          onValueChange={setExchangeRateMethod}
          options={[
            { label: 'Base de Datos (BCV)', value: 'RateDB' },
            { label: 'Establecer Manualmente', value: 'RateManual' }
          ]}
        />

        {exchangeRateMethod === 'RateManual' && (
          <View style={{ marginTop: 5 }}>
            <Text style={styles.label}>Monto Manual de Tasa:</Text>
            <TextInput 
              style={[styles.input, { fontSize: 18, fontWeight: 'bold', textAlign: 'center', color: '#16a34a' }]} 
              placeholder="Ej: 36.50" 
              value={manualRate} 
              onChangeText={setManualRate} 
              keyboardType="numeric" 
            />
          </View>
        )}
      </View>

      {/* TARJETA 3: URL DE LA TIENDA */}
      <View style={[styles.card, { borderColor: '#e2e8f0', borderWidth: 1, zIndex: 10 }]}>
        <View style={styles.cardHeaderTitle}>
          <MaterialIcons name="link" size={20} color="#475569" />
          <Text style={[styles.cardTitle, { color: '#475569' }]}>Enlace de Tienda</Text>
        </View>
        <Text style={styles.subtext}>Comparte este enlace con tus clientes para acceder al catálogo.</Text>
        
        <View style={styles.urlContainer}>
          <TextInput 
            style={styles.urlInput} 
            editable={false} 
            value={companyId ? `https://tienda.nexusposgobal.com/?company=${companyId}` : 'Generando URL...'} 
          />
          <TouchableOpacity style={styles.btnCopy} onPress={handleCopyUrl}>
            <MaterialIcons name="content-copy" size={20} color="#ffffff" />
          </TouchableOpacity>
        </View>
      </View>

      {/* CABECERA VITRINA */}
      <View style={styles.vitrinaTitleBox}>
        <MaterialIcons name="view-carousel" size={22} color="#1f2937" />
        <Text style={styles.vitrinaMainTitle}>Gestión de Vitrina Digital</Text>
      </View>
      <View style={styles.searchContainer}>
        <MaterialIcons name="search" size={22} color="#94a3b8" />
        <TextInput 
          style={styles.searchInput}
          placeholder="Buscar producto para configurar..."
          value={searchQuery}
          onChangeText={handleSearch}
        />
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1d4ed8" />
      
      {/* HEADER PRINCIPAL */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={onBack}>
          <MaterialIcons name="arrow-back" size={28} color="#ffffff" />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>Configuración Web</Text>
          <Text style={styles.headerSubtitle}>Conexión directa en la nube</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#2563eb" />
          <Text style={styles.loadingText}>Descargando datos...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredProductos}
          keyExtractor={(item, index) => (item.producto_ID || item.id || index).toString()}
          renderItem={renderVitrinaItem}
          ListHeaderComponent={headerContent}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          // Propiedad vital para evitar el corte por Z-Index en FlatList
          removeClippedSubviews={false}
        />
      )}

      {/* BOTON GUARDAR FLOTANTE */}
      {!loading && (
        <View style={styles.bottomFooter}>
          <TouchableOpacity 
            style={[styles.btnSave, saving && { backgroundColor: '#94a3b8' }]} 
            onPress={guardarConfiguracionNube}
            disabled={saving}
          >
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnSaveText}>Guardar Configuración General</Text>}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  header: {
    backgroundColor: '#1d4ed8', paddingTop: 60, paddingBottom: 25, paddingHorizontal: 20,
    flexDirection: 'row', alignItems: 'center', borderBottomLeftRadius: 20, borderBottomRightRadius: 20,
    shadowColor: '#1d4ed8', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 5, elevation: 6, zIndex: 100,
  },
  backButton: { marginRight: 15 },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: '#ffffff' },
  headerSubtitle: { fontSize: 12, color: '#bfdbfe' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 10, color: '#6b7280', fontSize: 14, fontWeight: 'bold' },
  listContent: { padding: 15, paddingBottom: 100 },
  
  card: { backgroundColor: '#ffffff', padding: 20, borderRadius: 12, marginBottom: 15, elevation: 2 },
  cardHeaderTitle: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: '#1f2937', marginLeft: 8 },
  label: { fontSize: 13, fontWeight: 'bold', color: '#475569', marginBottom: 6 },
  subtext: { fontSize: 12, color: '#64748b', marginBottom: 10 },
  
  input: { backgroundColor: '#f8fafc', padding: 12, borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0', color: '#334155', fontSize: 15, marginBottom: 15 },
  row: { flexDirection: 'row', gap: 10 },
  divider: { height: 1, backgroundColor: '#e2e8f0', marginVertical: 15 },
  
  // Custom Dropdown Absoluto
  customDropdownButton: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, paddingHorizontal: 12, height: 45 },
  customDropdownButtonActive: { borderColor: '#2563eb' },
  customDropdownListAbsolute: { position: 'absolute', top: 50, left: 0, right: 0, backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, elevation: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 5 },
  customDropdownItem: { paddingVertical: 12, paddingHorizontal: 15, borderBottomWidth: 1, borderBottomColor: '#f1f5f9', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  customDropdownItemText: { fontSize: 14, color: '#334155' },

  logoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 15, backgroundColor: '#f8fafc', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  btnLogo: { flexDirection: 'row', alignItems: 'center', padding: 8, backgroundColor: '#e2e8f0', borderRadius: 6 },
  logoPreview: { width: 45, height: 45, borderRadius: 22.5, borderWidth: 1, borderColor: '#cbd5e1' },
  
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 5 },
  
  urlContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f1f5f9', borderRadius: 30, paddingLeft: 15, borderWidth: 1, borderColor: '#cbd5e1', overflow: 'hidden' },
  urlInput: { flex: 1, color: '#2563eb', fontWeight: 'bold', fontSize: 13 },
  btnCopy: { backgroundColor: '#2563eb', padding: 12, alignItems: 'center', justifyContent: 'center' },

  // Estilos de Vitrina List
  vitrinaTitleBox: { flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 15, paddingHorizontal: 5 },
  vitrinaMainTitle: { fontSize: 18, fontWeight: '900', color: '#1f2937', marginLeft: 8 },
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#ffffff', borderRadius: 10, paddingHorizontal: 15, height: 45, elevation: 2, marginBottom: 15 },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 14 },
  
  vitrinaCard: { backgroundColor: '#ffffff', padding: 15, borderRadius: 10, marginBottom: 10, borderWidth: 1, borderColor: '#e2e8f0', borderLeftWidth: 4, borderLeftColor: '#3b82f6' },
  vitrinaHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  vitrinaName: { fontSize: 14, fontWeight: 'bold', color: '#1e293b', flex: 1, marginRight: 10 },
  switchBox: { alignItems: 'center' },
  vitrinaLabelSmall: { fontSize: 11, fontWeight: 'bold', color: '#64748b', marginBottom: 4 },
  
  chipTag: { backgroundColor: '#f1f5f9', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, marginRight: 8, borderWidth: 1, borderColor: '#e2e8f0' },
  chipTagActive: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  chipTagText: { fontSize: 12, fontWeight: 'bold', color: '#475569' },
  
  vitrinaInput: { backgroundColor: '#f8fafc', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 6, borderWidth: 1, borderColor: '#e2e8f0', fontSize: 14, color: '#0f172a' },

  bottomFooter: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 15, backgroundColor: '#ffffff', borderTopWidth: 1, borderTopColor: '#e2e8f0', elevation: 10 },
  btnSave: { backgroundColor: '#2563eb', padding: 16, borderRadius: 10, alignItems: 'center', shadowColor: '#2563eb', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 5 },
  btnSaveText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' }
});