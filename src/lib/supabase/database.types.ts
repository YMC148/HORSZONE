
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "app_settings": {
                  Row: {
                    "key": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"details": NonNullable<Json>,"id": number,"target_id": string | null,"target_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: never,"target_id"?: string | null,"target_type": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"id"?: never,"target_id"?: string | null,"target_type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"companies": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"name": string,"phone": string | null,"products": (Database["public"]['Enums']["product"])[],"siren": string,"status": Database["public"]['Enums']["company_status"],"status_reason": string | null,"type": Database["public"]['Enums']["company_type"],"verified_at": string | null,"verified_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string,"phone"?: string | null,"products"?: (Database["public"]['Enums']["product"])[],"siren": string,"status"?: Database["public"]['Enums']["company_status"],"status_reason"?: string | null,"type": Database["public"]['Enums']["company_type"],"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"phone"?: string | null,"products"?: (Database["public"]['Enums']["product"])[],"siren"?: string,"status"?: Database["public"]['Enums']["company_status"],"status_reason"?: string | null,"type"?: Database["public"]['Enums']["company_type"],"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"company_departments": {
                  Row: {
                    "company_id": string,"department": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"department": string
                  }
                  Update: {
                    "company_id"?: string,"department"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_departments_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"company_invitations": {
                  Row: {
                    "company_id": string,"created_at": string,"email": string,"id": string,"invited_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"email": string,"id"?: string,"invited_by"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"email"?: string,"id"?: string,"invited_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_invitations_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"company_members": {
                  Row: {
                    "company_id": string,"created_at": string,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"role"?: Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"role"?: Database["public"]['Enums']["member_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_members_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"documents": {
                  Row: {
                    "company_id": string,"created_at": string,"expires_on": string,"file_name": string | null,"id": string,"issued_on": string | null,"review_reason": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"rge_qualification": string | null,"status": Database["public"]['Enums']["document_status"],"storage_path": string,"type": Database["public"]['Enums']["document_type"],"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"expires_on": string,"file_name"?: string | null,"id"?: string,"issued_on"?: string | null,"review_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"rge_qualification"?: string | null,"status"?: Database["public"]['Enums']["document_status"],"storage_path": string,"type": Database["public"]['Enums']["document_type"],"uploaded_by"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"expires_on"?: string,"file_name"?: string | null,"id"?: string,"issued_on"?: string | null,"review_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"rge_qualification"?: string | null,"status"?: Database["public"]['Enums']["document_status"],"storage_path"?: string,"type"?: Database["public"]['Enums']["document_type"],"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string | null,"id": string,"is_admin": boolean,"last_department": string | null,"phone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id": string,"is_admin"?: boolean,"last_department"?: string | null,"phone"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id"?: string,"is_admin"?: boolean,"last_department"?: string | null,"phone"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"terms_acceptances": {
                  Row: {
                    "accepted_at": string,"id": number,"terms_version": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"id"?: never,"terms_version": string,"user_id": string
                  }
                  Update: {
                    "accepted_at"?: string,"id"?: never,"terms_version"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_invitation": string,"p_terms_version": string }; Returns: string
                           },
"admin_review_document":
{ Args: { "p_approve": boolean,"p_document": string,"p_expires_on"?: string,"p_reason": string }; Returns: undefined
                           },
"admin_set_company_status":
{ Args: { "p_company": string,"p_reason": string,"p_status": Database["public"]['Enums']["company_status"] }; Returns: undefined
                           },
"admin_set_setting":
{ Args: { "p_key": string,"p_value": Json }; Returns: undefined
                           },
"company_can_claim":
{ Args: { "target": string }; Returns: boolean
                           },
"create_company":
{ Args: { "p_departments": (string)[],"p_name": string,"p_phone": string,"p_products": (Database["public"]['Enums']["product"])[],"p_siren": string,"p_terms_version": string,"p_type": Database["public"]['Enums']["company_type"] }; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_company_owner":
{ Args: { "target": string }; Returns: boolean
                           },
"is_valid_department":
{ Args: { "code": string }; Returns: boolean
                           },
"missing_documents":
{ Args: { "target": string }; Returns: (Database["public"]['Enums']["document_type"])[]
                           },
"my_company_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"my_invitations":
{ Args: Record<PropertyKey, never>; Returns: {
              "company_id": string,"company_name": string,"id": string
            }[]
                           },
"remove_member":
{ Args: { "p_user": string }; Returns: undefined
                           },
"required_document_types":
{ Args: { "ctype": Database["public"]['Enums']["company_type"] }; Returns: (Database["public"]['Enums']["document_type"])[]
                           },
"set_company_departments":
{ Args: { "p_departments": (string)[] }; Returns: undefined
                           },
"setting":
{ Args: { "setting_key": string }; Returns: Json
                           },
"write_audit":
{ Args: { "p_action": string,"p_details"?: Json,"p_target_id": string,"p_target_type": string }; Returns: undefined
                           }
          }
          Enums: {
            "company_status": "pending"|"verified"|"rejected"|"suspended"|"struck_off","company_type": "regie"|"commercial"|"installateur"|"equipe_pose","document_status": "pending"|"approved"|"rejected","document_type": "kbis"|"urssaf"|"rc_pro"|"decennale"|"rge","member_role": "owner"|"member","product": "pv"|"pac"|"batterie"|"autre"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "company_status": ["pending", "verified", "rejected", "suspended", "struck_off"],"company_type": ["regie", "commercial", "installateur", "equipe_pose"],"document_status": ["pending", "approved", "rejected"],"document_type": ["kbis", "urssaf", "rc_pro", "decennale", "rge"],"member_role": ["owner", "member"],"product": ["pv", "pac", "batterie", "autre"]
          }
        }
} as const
