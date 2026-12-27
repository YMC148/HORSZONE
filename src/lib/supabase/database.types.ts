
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
                },"appointment_claims": {
                  Row: {
                    "appointment_id": string,"claimed_at": string,"company_id": string,"id": number,"release_reason": string | null,"released_at": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id": string,"claimed_at"?: string,"company_id": string,"id"?: never,"release_reason"?: string | null,"released_at"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "appointment_id"?: string,"claimed_at"?: string,"company_id"?: string,"id"?: never,"release_reason"?: string | null,"released_at"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointment_claims_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointment_claims_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"appointment_contacts": {
                  Row: {
                    "appointment_id": string,"ciphertext": string,"created_at": string,"purge_after": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id": string,"ciphertext": string,"created_at"?: string,"purge_after": string
                  }
                  Update: {
                    "appointment_id"?: string,"ciphertext"?: string,"created_at"?: string,"purge_after"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointment_contacts_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: true
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    }
                  ]
                },"appointments": {
                  Row: {
                    "cancel_reason": string | null,"city": string,"claimed_at": string | null,"claimed_by_company": string | null,"claimed_by_user": string | null,"commission": string | null,"company_id": string,"consent_at": string,"consent_channel": Database["public"]['Enums']["consent_channel"],"consent_third_party": boolean,"created_at": string,"created_by": string | null,"department": string,"energy_bill_monthly": number | null,"housing_type": Database["public"]['Enums']["housing_type"],"id": string,"income_bracket": Database["public"]['Enums']["income_bracket"],"is_owner": boolean,"notes": string | null,"origin": Database["public"]['Enums']["appointment_origin"],"origin_details": string | null,"outcome": Database["public"]['Enums']["appointment_outcome"] | null,"outcome_at": string | null,"postal_code": string,"product": Database["public"]['Enums']["product"],"starts_at": string,"status": Database["public"]['Enums']["appointment_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_reason"?: string | null,"city": string,"claimed_at"?: string | null,"claimed_by_company"?: string | null,"claimed_by_user"?: string | null,"commission"?: string | null,"company_id": string,"consent_at": string,"consent_channel": Database["public"]['Enums']["consent_channel"],"consent_third_party": boolean,"created_at"?: string,"created_by"?: string | null,"department": string,"energy_bill_monthly"?: number | null,"housing_type": Database["public"]['Enums']["housing_type"],"id"?: string,"income_bracket"?: Database["public"]['Enums']["income_bracket"],"is_owner": boolean,"notes"?: string | null,"origin": Database["public"]['Enums']["appointment_origin"],"origin_details"?: string | null,"outcome"?: Database["public"]['Enums']["appointment_outcome"] | null,"outcome_at"?: string | null,"postal_code": string,"product": Database["public"]['Enums']["product"],"starts_at": string,"status"?: Database["public"]['Enums']["appointment_status"]
                  }
                  Update: {
                    "cancel_reason"?: string | null,"city"?: string,"claimed_at"?: string | null,"claimed_by_company"?: string | null,"claimed_by_user"?: string | null,"commission"?: string | null,"company_id"?: string,"consent_at"?: string,"consent_channel"?: Database["public"]['Enums']["consent_channel"],"consent_third_party"?: boolean,"created_at"?: string,"created_by"?: string | null,"department"?: string,"energy_bill_monthly"?: number | null,"housing_type"?: Database["public"]['Enums']["housing_type"],"id"?: string,"income_bracket"?: Database["public"]['Enums']["income_bracket"],"is_owner"?: boolean,"notes"?: string | null,"origin"?: Database["public"]['Enums']["appointment_origin"],"origin_details"?: string | null,"outcome"?: Database["public"]['Enums']["appointment_outcome"] | null,"outcome_at"?: string | null,"postal_code"?: string,"product"?: Database["public"]['Enums']["product"],"starts_at"?: string,"status"?: Database["public"]['Enums']["appointment_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_claimed_by_company_fkey"
      columns: ["claimed_by_company"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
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
                },"crew_availability": {
                  Row: {
                    "company_id": string,"created_at": string,"date_from": string,"date_to": string,"department": string,"id": string,"note": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"date_from": string,"date_to": string,"department": string,"id"?: string,"note"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"date_from"?: string,"date_to"?: string,"department"?: string,"id"?: string,"note"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_availability_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"crew_profiles": {
                  Row: {
                    "certifications": string | null,"company_id": string,"description": string | null,"installers_count": number,"job_types": (Database["public"]['Enums']["job_type"])[],"photo_paths": (string)[],"updated_at": string,"vehicles_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "certifications"?: string | null,"company_id": string,"description"?: string | null,"installers_count"?: number,"job_types"?: (Database["public"]['Enums']["job_type"])[],"photo_paths"?: (string)[],"updated_at"?: string,"vehicles_count"?: number
                  }
                  Update: {
                    "certifications"?: string | null,"company_id"?: string,"description"?: string | null,"installers_count"?: number,"job_types"?: (Database["public"]['Enums']["job_type"])[],"photo_paths"?: (string)[],"updated_at"?: string,"vehicles_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_profiles_company_id_fkey"
      columns: ["company_id"]
isOneToOne: true
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"documents": {
                  Row: {
                    "company_id": string,"created_at": string,"expires_on": string,"expiry_alert_sent_at": string | null,"file_name": string | null,"id": string,"issued_on": string | null,"review_reason": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"rge_qualification": string | null,"status": Database["public"]['Enums']["document_status"],"storage_path": string,"type": Database["public"]['Enums']["document_type"],"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"expires_on": string,"expiry_alert_sent_at"?: string | null,"file_name"?: string | null,"id"?: string,"issued_on"?: string | null,"review_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"rge_qualification"?: string | null,"status"?: Database["public"]['Enums']["document_status"],"storage_path": string,"type": Database["public"]['Enums']["document_type"],"uploaded_by"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"expires_on"?: string,"expiry_alert_sent_at"?: string | null,"file_name"?: string | null,"id"?: string,"issued_on"?: string | null,"review_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"rge_qualification"?: string | null,"status"?: Database["public"]['Enums']["document_status"],"storage_path"?: string,"type"?: Database["public"]['Enums']["document_type"],"uploaded_by"?: string | null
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
                },"job_claims": {
                  Row: {
                    "claimed_at": string,"company_id": string,"id": number,"job_id": string,"release_reason": string | null,"released_at": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "claimed_at"?: string,"company_id": string,"id"?: never,"job_id": string,"release_reason"?: string | null,"released_at"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "claimed_at"?: string,"company_id"?: string,"id"?: never,"job_id"?: string,"release_reason"?: string | null,"released_at"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_claims_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_claims_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"jobs": {
                  Row: {
                    "accepted_at": string | null,"aid_types": (string)[],"building_type": Database["public"]['Enums']["building_type"],"cancel_reason": string | null,"city": string,"claimed_at": string | null,"claimed_by_company": string | null,"claimed_by_user": string | null,"client_informed_at": string | null,"company_id": string,"created_at": string,"created_by": string | null,"date_from": string,"date_to": string,"department": string,"duration_days": number,"finish_photo_paths": (string)[],"finished_at": string | null,"id": string,"is_aided": boolean,"job_type": Database["public"]['Enums']["job_type"],"material_provided": boolean,"notes": string | null,"postal_code": string,"power_or_model": string,"price_eur": number,"proposed_to": string | null,"publisher_rank": number,"started_at": string | null,"status": Database["public"]['Enums']["job_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"aid_types"?: (string)[],"building_type": Database["public"]['Enums']["building_type"],"cancel_reason"?: string | null,"city": string,"claimed_at"?: string | null,"claimed_by_company"?: string | null,"claimed_by_user"?: string | null,"client_informed_at"?: string | null,"company_id": string,"created_at"?: string,"created_by"?: string | null,"date_from": string,"date_to": string,"department": string,"duration_days": number,"finish_photo_paths"?: (string)[],"finished_at"?: string | null,"id"?: string,"is_aided": boolean,"job_type": Database["public"]['Enums']["job_type"],"material_provided": boolean,"notes"?: string | null,"postal_code": string,"power_or_model": string,"price_eur": number,"proposed_to"?: string | null,"publisher_rank": number,"started_at"?: string | null,"status"?: Database["public"]['Enums']["job_status"]
                  }
                  Update: {
                    "accepted_at"?: string | null,"aid_types"?: (string)[],"building_type"?: Database["public"]['Enums']["building_type"],"cancel_reason"?: string | null,"city"?: string,"claimed_at"?: string | null,"claimed_by_company"?: string | null,"claimed_by_user"?: string | null,"client_informed_at"?: string | null,"company_id"?: string,"created_at"?: string,"created_by"?: string | null,"date_from"?: string,"date_to"?: string,"department"?: string,"duration_days"?: number,"finish_photo_paths"?: (string)[],"finished_at"?: string | null,"id"?: string,"is_aided"?: boolean,"job_type"?: Database["public"]['Enums']["job_type"],"material_provided"?: boolean,"notes"?: string | null,"postal_code"?: string,"power_or_model"?: string,"price_eur"?: number,"proposed_to"?: string | null,"publisher_rank"?: number,"started_at"?: string | null,"status"?: Database["public"]['Enums']["job_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "jobs_claimed_by_company_fkey"
      columns: ["claimed_by_company"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jobs_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jobs_proposed_to_fkey"
      columns: ["proposed_to"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "appointment_id": string | null,"body": string,"created_at": string,"id": number,"is_system": boolean,"job_id": string | null,"sender_company": string | null,"sender_user": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"body": string,"created_at"?: string,"id"?: never,"is_system"?: boolean,"job_id"?: string | null,"sender_company"?: string | null,"sender_user"?: string | null
                  }
                  Update: {
                    "appointment_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: never,"is_system"?: boolean,"job_id"?: string | null,"sender_company"?: string | null,"sender_user"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_sender_company_fkey"
      columns: ["sender_company"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"created_at": string,"email_status": string,"id": number,"kind": string,"push_status": string,"read_at": string | null,"title": string,"url": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"email_status"?: string,"id"?: never,"kind": string,"push_status"?: string,"read_at"?: string | null,"title": string,"url"?: string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"email_status"?: string,"id"?: never,"kind"?: string,"push_status"?: string,"read_at"?: string | null,"title"?: string,"url"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string | null,"id": string,"is_admin": boolean,"last_department": string | null,"last_email_at": string | null,"notify_email": boolean,"notify_new_listings": boolean,"phone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id": string,"is_admin"?: boolean,"last_department"?: string | null,"last_email_at"?: string | null,"notify_email"?: boolean,"notify_new_listings"?: boolean,"phone"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id"?: string,"is_admin"?: boolean,"last_department"?: string | null,"last_email_at"?: string | null,"notify_email"?: boolean,"notify_new_listings"?: boolean,"phone"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": number,"p256dh": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: never,"p256dh": string,"user_agent"?: string | null,"user_id": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: never,"p256dh"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reports": {
                  Row: {
                    "against_company": string,"appointment_id": string | null,"created_at": string,"decision_note": string | null,"details": string | null,"id": string,"job_id": string | null,"kind": Database["public"]['Enums']["report_kind"],"reporter_company": string,"reporter_user": string | null,"resolved_at": string | null,"resolved_by": string | null,"status": Database["public"]['Enums']["report_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "against_company": string,"appointment_id"?: string | null,"created_at"?: string,"decision_note"?: string | null,"details"?: string | null,"id"?: string,"job_id"?: string | null,"kind": Database["public"]['Enums']["report_kind"],"reporter_company": string,"reporter_user"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"status"?: Database["public"]['Enums']["report_status"]
                  }
                  Update: {
                    "against_company"?: string,"appointment_id"?: string | null,"created_at"?: string,"decision_note"?: string | null,"details"?: string | null,"id"?: string,"job_id"?: string | null,"kind"?: Database["public"]['Enums']["report_kind"],"reporter_company"?: string,"reporter_user"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"status"?: Database["public"]['Enums']["report_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_against_company_fkey"
      columns: ["against_company"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_appointment_id_fkey"
      columns: ["appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_reporter_company_fkey"
      columns: ["reporter_company"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"stripe_events": {
                  Row: {
                    "id": string,"received_at": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"received_at"?: string,"type": string
                  }
                  Update: {
                    "id"?: string,"received_at"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"subscription_invoices": {
                  Row: {
                    "amount_cents": number,"company_id": string,"created_at": string,"currency": string,"hosted_url": string | null,"id": string,"number": string | null,"pdf_url": string | null,"period_end": string | null,"period_start": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"company_id": string,"created_at"?: string,"currency"?: string,"hosted_url"?: string | null,"id": string,"number"?: string | null,"pdf_url"?: string | null,"period_end"?: string | null,"period_start"?: string | null,"status": string
                  }
                  Update: {
                    "amount_cents"?: number,"company_id"?: string,"created_at"?: string,"currency"?: string,"hosted_url"?: string | null,"id"?: string,"number"?: string | null,"pdf_url"?: string | null,"period_end"?: string | null,"period_start"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscription_invoices_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"subscriptions": {
                  Row: {
                    "cancel_at_period_end": boolean,"company_id": string,"created_at": string,"current_period_end": string | null,"price_cents": number | null,"status": string,"stripe_customer_id": string | null,"stripe_subscription_id": string | null,"trial_end": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_at_period_end"?: boolean,"company_id": string,"created_at"?: string,"current_period_end"?: string | null,"price_cents"?: number | null,"status": string,"stripe_customer_id"?: string | null,"stripe_subscription_id"?: string | null,"trial_end"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "cancel_at_period_end"?: boolean,"company_id"?: string,"created_at"?: string,"current_period_end"?: string | null,"price_cents"?: number | null,"status"?: string,"stripe_customer_id"?: string | null,"stripe_subscription_id"?: string | null,"trial_end"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_company_id_fkey"
      columns: ["company_id"]
isOneToOne: true
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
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
"admin_billing_overview":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": number,"canceling": number,"mrr_cents": number,"past_due": number,"trialing": number
            }[]
                           },
"admin_daily_stats":
{ Args: { "p_days"?: number }; Returns: {
              "claimed": number,"day": string,"is_business_day": boolean,"jobs_claimed": number,"jobs_published": number,"published": number
            }[]
                           },
"admin_resolve_report":
{ Args: { "p_decision": Database["public"]['Enums']["report_status"],"p_note": string,"p_report": string,"p_sanction"?: Database["public"]['Enums']["company_status"] }; Returns: undefined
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
"advance_job":
{ Args: { "p_job": string,"p_photo_paths"?: (string)[],"p_to": Database["public"]['Enums']["job_status"] }; Returns: undefined
                           },
"cancel_appointment":
{ Args: { "p_appointment": string,"p_reason": string }; Returns: undefined
                           },
"cancel_job":
{ Args: { "p_job": string,"p_reason": string }; Returns: undefined
                           },
"claim_appointment":
{ Args: { "p_appointment": string }; Returns: undefined
                           },
"claim_job":
{ Args: { "p_job": string }; Returns: undefined
                           },
"company_can_claim":
{ Args: { "target": string }; Returns: boolean
                           },
"company_has_access":
{ Args: { "target": string }; Returns: boolean
                           },
"company_has_valid_rge":
{ Args: { "jt": Database["public"]['Enums']["job_type"],"target": string }; Returns: boolean
                           },
"company_reliability":
{ Args: { "p_companies": (string)[] }; Returns: {
              "company_id": string,"completed": number,"sanctioned": number,"score": number
            }[]
                           },
"company_type_of":
{ Args: { "target": string }; Returns: Database["public"]['Enums']["company_type"]
                           },
"confirm_client_informed":
{ Args: { "p_job": string }; Returns: undefined
                           },
"create_company":
{ Args: { "p_departments": (string)[],"p_name": string,"p_phone": string,"p_products": (Database["public"]['Enums']["product"])[],"p_siren": string,"p_terms_version": string,"p_type": Database["public"]['Enums']["company_type"] }; Returns: string
                           },
"document_expiry_alerts":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"expire_appointments":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"expire_jobs":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_appointment_participant":
{ Args: { "target": string }; Returns: boolean
                           },
"is_company_owner":
{ Args: { "target": string }; Returns: boolean
                           },
"is_job_participant":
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
"notify_admins":
{ Args: { "p_body": string,"p_kind": string,"p_title": string,"p_url": string }; Returns: undefined
                           },
"notify_company":
{ Args: { "p_body": string,"p_company": string,"p_except_user"?: string,"p_kind": string,"p_title": string,"p_url": string }; Returns: undefined
                           },
"notify_new_listing":
{ Args: { "p_body": string,"p_department": string,"p_kind": string,"p_only_company": string,"p_publisher": string,"p_title": string,"p_types": (Database["public"]['Enums']["company_type"])[],"p_url": string }; Returns: undefined
                           },
"paris_time":
{ Args: { "ts": string }; Returns: string
                           },
"post_job_system_message":
{ Args: { "p_body": string,"p_job": string }; Returns: undefined
                           },
"post_system_message":
{ Args: { "p_appointment": string,"p_body": string }; Returns: undefined
                           },
"prepare_account_deletion":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"publish_appointment":
{ Args: { "p_city": string,"p_commission": string,"p_consent_at": string,"p_consent_channel": Database["public"]['Enums']["consent_channel"],"p_consent_third_party": boolean,"p_contact_ciphertext": string,"p_department": string,"p_energy_bill_monthly": number,"p_housing_type": Database["public"]['Enums']["housing_type"],"p_income_bracket": Database["public"]['Enums']["income_bracket"],"p_is_owner": boolean,"p_notes": string,"p_origin": Database["public"]['Enums']["appointment_origin"],"p_origin_details": string,"p_postal_code": string,"p_product": Database["public"]['Enums']["product"],"p_starts_at": string }; Returns: string
                           },
"publish_job":
{ Args: { "p_aid_types": (string)[],"p_building_type": Database["public"]['Enums']["building_type"],"p_city": string,"p_date_from": string,"p_date_to": string,"p_department": string,"p_duration_days": number,"p_is_aided": boolean,"p_job_type": Database["public"]['Enums']["job_type"],"p_material_provided": boolean,"p_notes": string,"p_postal_code": string,"p_power_or_model": string,"p_price_eur": number,"p_proposed_to"?: string,"p_publisher_rank": number }; Returns: string
                           },
"purge_appointment_contacts":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"release_appointment":
{ Args: { "p_appointment": string,"p_reason": string }; Returns: undefined
                           },
"release_job":
{ Args: { "p_job": string,"p_reason": string }; Returns: undefined
                           },
"remove_member":
{ Args: { "p_user": string }; Returns: undefined
                           },
"report_appointment":
{ Args: { "p_appointment": string,"p_details": string,"p_kind": Database["public"]['Enums']["report_kind"] }; Returns: string
                           },
"report_job":
{ Args: { "p_details": string,"p_job": string,"p_kind": Database["public"]['Enums']["report_kind"] }; Returns: string
                           },
"required_document_types":
{ Args: { "ctype": Database["public"]['Enums']["company_type"] }; Returns: (Database["public"]['Enums']["document_type"])[]
                           },
"reschedule_appointment":
{ Args: { "p_appointment": string,"p_starts_at": string }; Returns: undefined
                           },
"rge_covers":
{ Args: { "jt": Database["public"]['Enums']["job_type"],"qualification": string }; Returns: boolean
                           },
"set_appointment_outcome":
{ Args: { "p_appointment": string,"p_details": string,"p_outcome": Database["public"]['Enums']["appointment_outcome"] }; Returns: undefined
                           },
"set_company_departments":
{ Args: { "p_departments": (string)[] }; Returns: undefined
                           },
"setting":
{ Args: { "setting_key": string }; Returns: Json
                           },
"subcontracting_rank_error":
{ Args: { "p_building": Database["public"]['Enums']["building_type"],"p_is_aided": boolean,"p_publisher_rank": number }; Returns: string
                           },
"upsert_crew_profile":
{ Args: { "p_certifications": string,"p_description": string,"p_installers": number,"p_job_types": (Database["public"]['Enums']["job_type"])[],"p_photo_paths": (string)[],"p_vehicles": number }; Returns: undefined
                           },
"write_audit":
{ Args: { "p_action": string,"p_details"?: Json,"p_target_id": string,"p_target_type": string }; Returns: undefined
                           }
          }
          Enums: {
            "appointment_origin": "formulaire_web"|"recommandation"|"salon"|"rappel_client"|"autre","appointment_outcome": "honore"|"signe"|"client_absent"|"fausses_infos","appointment_status": "open"|"claimed"|"cancelled"|"expired"|"done","building_type": "maison_individuelle"|"autre","company_status": "pending"|"verified"|"rejected"|"suspended"|"struck_off","company_type": "regie"|"commercial"|"installateur"|"equipe_pose","consent_channel": "formulaire_web"|"telephone_entrant"|"en_personne"|"email"|"autre","document_status": "pending"|"approved"|"rejected","document_type": "kbis"|"urssaf"|"rc_pro"|"decennale"|"rge","housing_type": "maison"|"appartement"|"autre","income_bracket": "tres_modeste"|"modeste"|"intermediaire"|"superieur"|"inconnu","job_status": "open"|"claimed"|"in_progress"|"finished"|"accepted"|"cancelled"|"expired","job_type": "pv"|"pac_air_eau"|"pac_air_air"|"batterie"|"autre","member_role": "owner"|"member","product": "pv"|"pac"|"batterie"|"autre","report_kind": "client_absent"|"fausses_infos"|"rdv_non_honore"|"comportement"|"autre","report_status": "open"|"sanctioned"|"dismissed"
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
            "appointment_origin": ["formulaire_web", "recommandation", "salon", "rappel_client", "autre"],"appointment_outcome": ["honore", "signe", "client_absent", "fausses_infos"],"appointment_status": ["open", "claimed", "cancelled", "expired", "done"],"building_type": ["maison_individuelle", "autre"],"company_status": ["pending", "verified", "rejected", "suspended", "struck_off"],"company_type": ["regie", "commercial", "installateur", "equipe_pose"],"consent_channel": ["formulaire_web", "telephone_entrant", "en_personne", "email", "autre"],"document_status": ["pending", "approved", "rejected"],"document_type": ["kbis", "urssaf", "rc_pro", "decennale", "rge"],"housing_type": ["maison", "appartement", "autre"],"income_bracket": ["tres_modeste", "modeste", "intermediaire", "superieur", "inconnu"],"job_status": ["open", "claimed", "in_progress", "finished", "accepted", "cancelled", "expired"],"job_type": ["pv", "pac_air_eau", "pac_air_air", "batterie", "autre"],"member_role": ["owner", "member"],"product": ["pv", "pac", "batterie", "autre"],"report_kind": ["client_absent", "fausses_infos", "rdv_non_honore", "comportement", "autre"],"report_status": ["open", "sanctioned", "dismissed"]
          }
        }
} as const
