import React, { useState, useRef } from 'react';
import Categorias from './Categorias';
import Inventario from './Inventario';
import Tasa from './Tasa';
import EntradaStock from './entrada_stock';
import SalidaStock from './salida_stock';
import TraspasoStock from './traspaso_stock';
import Configuracion from './Configuracion';
// -------------------------------------
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  StatusBar, 
  ScrollView,
  Modal,
  Animated,
  Dimensions
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { getAuth, signOut } from 'firebase/auth';

const { height } = Dimensions.get('window');

export default function Inicio({ onLogout }) {
  const [modalVisible, setModalVisible] = useState(false);
  const [currentSubMenu, setCurrentSubMenu] = useState({ title: '', items: [] });
  const [currentScreen, setCurrentScreen] = useState('inicio'); // <--- AGREGAR ESTE ESTADO

  // Animación para el desplazamiento independiente de la tarjeta
  const slideAnim = useRef(new Animated.Value(height)).current;

  const handleLogout = async () => {
    try {
      const auth = getAuth(); 
      await signOut(auth);
      onLogout(); 
    } catch (error) {
      console.error('Error al cerrar sesión', error);
    }
  };

  // Abre el menú: El fondo hace Fade In (por el Modal) y la tarjeta sube desde abajo
  const openSubMenu = (title, items) => {
    setCurrentSubMenu({ title, items });
    setModalVisible(true);
    
    Animated.timing(slideAnim, {
      toValue: 0,
      duration: 300,
      useNativeDriver: true,
    }).start();
  };

  // Cierra el menú: La tarjeta baja primero y luego se desvanece el fondo oscuro
  const closeSubMenu = () => {
    Animated.timing(slideAnim, {
      toValue: height,
      duration: 250,
      useNativeDriver: true,
    }).start(() => {
      setModalVisible(false);
    });
  };

  // --- ESTRUCTURA DE DATOS DEL MENÚ (Iconos 100% compatibles con Expo) ---
  const menuData = [
    { 
      id: 'tasa', 
      title: 'Tasa del Día', 
      icon: 'monetization-on', 
      color: '#10b981', 
      type: 'direct' 
    },
    { 
      id: 'inventario', 
      title: 'Inventario', 
      icon: 'inventory', 
      color: '#f59e0b', 
      type: 'submenu', // <-- MODIFICADO DE 'direct' a 'submenu'
      subItems: [      // <-- AÑADIDO: Opciones del submenú
        { id: 'inventario_main', title: 'Inventario General', icon: 'inventory', color: '#f59e0b' },
        { id: 'entrada_stock', title: 'Entrada de Stock', icon: 'add-box', color: '#10b981' },
        { id: 'salida_stock', title: 'Salida de Stock', icon: 'indeterminate-check-box', color: '#ef4444' },
        { id: 'traspaso_stock', title: 'Traspaso de Stock', icon: 'swap-horiz', color: '#3b82f6' }
      ]
    },
    { 
      id: 'tienda', 
      title: 'Tienda Online', 
      icon: 'store', 
      color: '#8b5cf6', 
      type: 'submenu',
      subItems: [
        { id: 'ver_tienda', title: 'Ver Tienda', icon: 'store', color: '#8b5cf6' },
        { id: 'conf_tienda', title: 'Configuración', icon: 'settings', color: '#6b7280' }
      ]
    },
    { 
      id: 'datos_basicos', 
      title: 'Datos Básicos', 
      icon: 'storage', 
      color: '#3b82f6', 
      type: 'submenu',
      subItems: [
        { id: 'categorias', title: 'Categoría de Producto', icon: 'category', color: '#3b82f6' },
        { id: 'uni_emp', title: 'Unidades de Empaque', icon: 'straighten', color: '#3b82f6' },
        { id: 'sucursales', title: 'Sucursales', icon: 'business', color: '#3b82f6' }
      ]
    }
  ];

  if (currentScreen === 'inventario') {
    return <Inventario onBack={() => setCurrentScreen('inicio')} />;
  }
  if (currentScreen === 'categorias') {
    return <Categorias onBack={() => setCurrentScreen('inicio')} />;
  }
  if (currentScreen === 'tasa') {
    return <Tasa onBack={() => setCurrentScreen('inicio')} />;
  }
  if (currentScreen === 'entrada_stock') {
    return <EntradaStock onBack={() => setCurrentScreen('inicio')} />;
  }
  if (currentScreen === 'salida_stock') {
    return <SalidaStock onBack={() => setCurrentScreen('inicio')} />;
  }
  if (currentScreen === 'traspaso_stock') {
    return <TraspasoStock onBack={() => setCurrentScreen('inicio')} />;
  }
  if (currentScreen === 'conf_tienda') {
    return <Configuracion onBack={() => setCurrentScreen('inicio')} />;
  }
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1d4ed8" />
      
      {/* Cabecera Principal */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View>
            <Text style={styles.headerTitle}>NEXUS POS</Text>
            <Text style={styles.welcomeText}>¡Bienvenido, Administrador!</Text>
          </View>
          <TouchableOpacity style={styles.logoutIconBtn} onPress={handleLogout}>
            <MaterialIcons name="logout" size={24} color="#ffffff" />
          </TouchableOpacity>
        </View>
      </View>

      {/* --- CUERPO PRINCIPAL (GRID DE TARJETAS) --- */}
      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={true}
      >
        <Text style={styles.sectionTitle}>Panel de Control</Text>
        
        <View style={styles.gridContainer}>
          {menuData.map((item) => (
            <TouchableOpacity 
              key={item.id} 
              style={[styles.card, { borderTopColor: item.color }]}
              activeOpacity={0.8}
              onPress={() => {
                if (item.type === 'submenu') {
                  openSubMenu(item.title, item.subItems);
                } else if (item.id === 'tasa') { // <-- Se eliminó el "else if" de inventario porque ahora lo gestiona el submenu
                  setCurrentScreen('tasa'); // 🔥 ESTA ES LA LÍNEA QUE TE FALTA
                } else {
                  console.log(`Navegando directo a: ${item.title}`);
                }
              }}
            >
              <View style={[styles.iconContainer, { backgroundColor: item.color + '15' }]}>
                <MaterialIcons name={item.icon} size={32} color={item.color} />
              </View>
              <Text style={styles.cardTitle}>{item.title}</Text>
              
              {item.type === 'submenu' && (
                <View style={styles.submenuIndicator}>
                  <Text style={styles.submenuIndicatorText}>{item.subItems.length} opciones</Text>
                  <MaterialIcons name="expand-more" size={14} color="#9ca3af" />
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* --- PANEL INFERIOR SLIDE CON FONDO FADE IN --- */}
      <Modal
        animationType="fade" // El fondo se oscurece uniformemente desde el centro sin subir
        transparent={true}
        visible={modalVisible}
        onRequestClose={closeSubMenu}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={styles.modalDismissArea} onPress={closeSubMenu} activeOpacity={1} />
          
          {/* Tarjeta animada que se despliega de manera independiente desde abajo */}
          <Animated.View 
            style={[
              styles.bottomSheet, 
              { transform: [{ translateY: slideAnim }] }
            ]}
          >
            <View style={styles.bottomSheetHandle} />
            
            <View style={styles.bottomSheetHeader}>
              <Text style={styles.bottomSheetTitle}>{currentSubMenu.title}</Text>
              <TouchableOpacity onPress={closeSubMenu} style={styles.closeBtn}>
                <MaterialIcons name="close" size={24} color="#6b7280" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.subItemsContainer} showsVerticalScrollIndicator={false}>
              {currentSubMenu.items.map((subItem) => (
                <TouchableOpacity 
                  key={subItem.id} 
                  style={styles.subItemRow}
                  activeOpacity={0.7}
                  onPress={() => {
                    console.log(`Navegando a: ${subItem.title}`);
                    if (subItem.id === 'categorias') {
                      setCurrentScreen('categorias');
                    } else if (subItem.id === 'inventario_main') {
                      setCurrentScreen('inventario');
                    } else if (subItem.id === 'entrada_stock') {
                      setCurrentScreen('entrada_stock');
                    } else if (subItem.id === 'salida_stock') {
                      setCurrentScreen('salida_stock');
                    } else if (subItem.id === 'traspaso_stock') {
                      setCurrentScreen('traspaso_stock');
                    } else if (subItem.id === 'conf_tienda') { 
                      setCurrentScreen('conf_tienda');
                    }
                    closeSubMenu();
                  }}
                >
                  <View style={[styles.subItemIconCircle, { backgroundColor: subItem.color + '15' }]}>
                    <MaterialIcons name={subItem.icon} size={22} color={subItem.color} />
                  </View>
                  <Text style={styles.subItemTitle}>{subItem.title}</Text>
                  <MaterialIcons name="chevron-right" size={20} color="#d1d5db" />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: '#f3f4f6' 
  },
  header: {
    backgroundColor: '#1d4ed8', 
    paddingTop: 60, 
    paddingBottom: 30,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    shadowColor: '#1d4ed8',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 1.5,
  },
  welcomeText: {
    fontSize: 14,
    color: '#bfdbfe',
    marginTop: 2,
    fontWeight: '300',
  },
  logoutIconBtn: {
    width: 40,
    height: 40,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#374151',
    marginBottom: 15,
    marginLeft: 5,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  card: {
    backgroundColor: '#ffffff',
    width: '47%', 
    aspectRatio: 1, 
    borderRadius: 20,
    padding: 15,
    marginBottom: 15,
    borderTopWidth: 4, 
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
    justifyContent: 'space-between',
  },
  iconContainer: {
    width: 50,
    height: 50,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1f2937',
    marginTop: 10,
  },
  submenuIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 5,
  },
  submenuIndicatorText: {
    fontSize: 10,
    color: '#9ca3af',
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)', // El fondo oscurece toda la pantalla uniformemente
    justifyContent: 'flex-end', 
  },
  modalDismissArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  bottomSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 25,
    paddingBottom: 40,
    paddingTop: 15,
    minHeight: height * 0.35, 
    maxHeight: height * 0.6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -5 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 10,
  },
  bottomSheetHandle: {
    width: 40,
    height: 5,
    backgroundColor: '#e5e7eb',
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 20,
  },
  bottomSheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  bottomSheetTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1f2937',
  },
  closeBtn: {
    width: 32,
    height: 32,
    backgroundColor: '#f3f4f6',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  subItemsContainer: {
    paddingBottom: 20,
  },
  subItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    padding: 15,
    borderRadius: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#f3f4f6',
  },
  subItemIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  subItemTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#374151',
  }
});